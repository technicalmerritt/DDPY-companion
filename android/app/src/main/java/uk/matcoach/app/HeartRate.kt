package uk.matcoach.app

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import org.json.JSONObject
import java.util.UUID

/**
 * Bluetooth heart rate, in both directions.
 * Reads the standard Heart Rate Measurement from a watch or strap, and can repeat it:
 * the phone then advertises itself as a heart rate monitor that another device (an iPad) can connect to.
 * Callers must hold the Bluetooth scan, connect and advertise permissions first.
 */
@SuppressLint("MissingPermission")
@Suppress("DEPRECATION")
class HeartRate(private val context: Context, private val emit: (String, String) -> Unit) {
    private val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    private val adapter get() = manager.adapter
    private val main = Handler(Looper.getMainLooper())

    private var gatt: BluetoothGatt? = null
    private var wanted: String? = null
    private var name = ""
    private var scanning = false

    private var server: BluetoothGattServer? = null
    private var measurement: BluetoothGattCharacteristic? = null
    private val subscribers = LinkedHashSet<BluetoothDevice>()
    private var advertising = false
    private var last = byteArrayOf(0, 0)

    private fun state(state: String, error: String? = null, address: String? = null) {
        emit("hr.state", JSONObject().put("state", state).put("name", name).apply { error?.let { put("error", it) }; address?.let { put("address", it) } }.toString())
    }
    private fun relayState(error: String? = null) {
        emit("hr.relay", JSONObject().put("on", advertising).put("subs", subscribers.size).apply { error?.let { put("error", it) } }.toString())
    }
    private fun ready(): Boolean {
        if (adapter == null) { state("off", "This phone has no Bluetooth."); return false }
        if (!adapter.isEnabled) { state("off", "Bluetooth is switched off. Turn it on and try again."); return false }
        return true
    }

    // ---- reading from the watch ----
    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val label = result.device.name ?: result.scanRecord?.deviceName ?: "Heart rate device"
            emit("hr.found", JSONObject().put("name", label).put("address", result.device.address).toString())
        }
        override fun onScanFailed(errorCode: Int) { scanning = false; state("off", "The Bluetooth search failed (code $errorCode).") }
    }
    fun scan() {
        if (!ready()) return
        stopScan()
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()
        adapter.bluetoothLeScanner?.startScan(listOf(filter), ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scanCallback)
        scanning = true
        state("scanning")
        main.postDelayed({ if (scanning) { stopScan(); if (gatt == null) state("off") } }, 20_000)
    }
    private fun stopScan() { if (scanning) runCatching { adapter.bluetoothLeScanner?.stopScan(scanCallback) }; scanning = false }

    fun connect(address: String) {
        if (!ready()) return
        stopScan()
        gatt?.close()
        wanted = address
        val device = runCatching { adapter.getRemoteDevice(address) }.getOrNull() ?: return state("off", "That device could not be found.")
        name = device.name ?: name
        state("connecting")
        gatt = device.connectGatt(context, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
    }

    private val gattCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED) { g.discoverServices(); return }
            if (newState != BluetoothProfile.STATE_DISCONNECTED) return
            g.close()
            if (gatt == g) gatt = null
            val address = wanted
            if (address != null) {
                // Dropped, not asked to stop: keep trying quietly. The system reconnects when the watch is back in range.
                state("connecting")
                main.postDelayed({ if (wanted == address && gatt == null) gatt = adapter.getRemoteDevice(address).connectGatt(context, true, this, BluetoothDevice.TRANSPORT_LE) }, 1500)
            } else state("off")
        }
        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            val ch = g.getService(SERVICE)?.getCharacteristic(MEASUREMENT)
            if (ch == null) { wanted = null; g.disconnect(); state("off", "That device does not broadcast heart rate. On the watch, switch on heart rate broadcasting first."); return }
            g.setCharacteristicNotification(ch, true)
            ch.getDescriptor(CONFIG)?.let { it.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE; g.writeDescriptor(it) }
            state("on", address = g.device.address)
        }
        override fun onCharacteristicChanged(g: BluetoothGatt, ch: BluetoothGattCharacteristic) {
            val v = ch.value ?: return
            if (ch.uuid != MEASUREMENT || v.size < 2) return
            // Flags bit 0: 0 means the rate is one byte, 1 means two bytes, little-endian.
            val bpm = if (v[0].toInt() and 1 == 0) v[1].toInt() and 0xff else if (v.size >= 3) (v[1].toInt() and 0xff) or ((v[2].toInt() and 0xff) shl 8) else return
            emit("hr.bpm", bpm.toString())
            forward(bpm)
        }
    }

    // ---- repeating to another device ----
    private val advertiseCallback = object : AdvertiseCallback() {
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings) { advertising = true; relayState() }
        override fun onStartFailure(errorCode: Int) { advertising = false; closeServer(); relayState("This phone could not start broadcasting (code $errorCode). Some phones do not support it.") }
    }
    private val serverCallback = object : BluetoothGattServerCallback() {
        override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_DISCONNECTED && subscribers.remove(device)) relayState()
        }
        override fun onCharacteristicReadRequest(device: BluetoothDevice, requestId: Int, offset: Int, ch: BluetoothGattCharacteristic) {
            val value = if (ch.uuid == LOCATION) byteArrayOf(2) /* wrist */ else last
            server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, value)
        }
        override fun onDescriptorReadRequest(device: BluetoothDevice, requestId: Int, offset: Int, descriptor: BluetoothGattDescriptor) {
            val on = device in subscribers
            server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, if (on) BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE else BluetoothGattDescriptor.DISABLE_NOTIFICATION_VALUE)
        }
        override fun onDescriptorWriteRequest(device: BluetoothDevice, requestId: Int, descriptor: BluetoothGattDescriptor, preparedWrite: Boolean, responseNeeded: Boolean, offset: Int, value: ByteArray?) {
            val on = value != null && value.isNotEmpty() && value[0].toInt() and 1 == 1
            val changed = if (on) subscribers.add(device) else subscribers.remove(device)
            if (responseNeeded) server?.sendResponse(device, requestId, BluetoothGatt.GATT_SUCCESS, 0, null)
            if (changed) relayState()
        }
    }
    fun relay(on: Boolean) {
        if (!on) { stopRelay(); relayState(); return }
        if (!ready()) return
        val advertiser = adapter.bluetoothLeAdvertiser ?: return relayState("This phone cannot broadcast as a Bluetooth device.")
        if (server != null) return relayState()
        val s = manager.openGattServer(context, serverCallback) ?: return relayState("Could not start the Bluetooth service.")
        val service = BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY)
        val m = BluetoothGattCharacteristic(MEASUREMENT, BluetoothGattCharacteristic.PROPERTY_NOTIFY, 0)
        m.addDescriptor(BluetoothGattDescriptor(CONFIG, BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE))
        service.addCharacteristic(m)
        service.addCharacteristic(BluetoothGattCharacteristic(LOCATION, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ))
        s.addService(service)
        server = s; measurement = m
        advertiser.startAdvertising(
            AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY).setConnectable(true).setTimeout(0).build(),
            AdvertiseData.Builder().addServiceUuid(ParcelUuid(SERVICE)).build(),
            AdvertiseData.Builder().setIncludeDeviceName(true).build(),
            advertiseCallback)
    }
    private fun forward(bpm: Int) {
        val s = server ?: return
        val m = measurement ?: return
        last = byteArrayOf(0, bpm.coerceIn(0, 255).toByte())
        m.value = last
        for (d in subscribers.toList()) runCatching { s.notifyCharacteristicChanged(d, m, false) }
    }
    private fun closeServer() { runCatching { server?.close() }; server = null; measurement = null; subscribers.clear() }
    private fun stopRelay() {
        runCatching { adapter?.bluetoothLeAdvertiser?.stopAdvertising(advertiseCallback) }
        advertising = false
        closeServer()
    }

    /** Disconnects everything. */
    fun stop() {
        wanted = null
        stopScan()
        runCatching { gatt?.disconnect(); gatt?.close() }
        gatt = null
        stopRelay()
        state("off"); relayState()
    }

    companion object {
        val SERVICE: UUID = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb")
        val MEASUREMENT: UUID = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb")
        val LOCATION: UUID = UUID.fromString("00002a38-0000-1000-8000-00805f9b34fb")
        val CONFIG: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    }
}
