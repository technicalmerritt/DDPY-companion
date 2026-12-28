package uk.matcoach.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.Manifest
import android.content.pm.PackageManager
import android.view.WindowManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.documentfile.provider.DocumentFile
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

/**
 * The Android shell. The whole app is the web bundle in the APK's assets, shown in a WebView.
 * This class serves those files, keeps the database file safe, and gives the web code a few
 * phone abilities through the `MatCoach` bridge: files, the DDPY app, the clipboard and Health Connect.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private val prefs by lazy { getSharedPreferences("matcoach", Context.MODE_PRIVATE) }
    private val dbFile by lazy { File(filesDir, "matcoach.db") }
    private val dbBackup by lazy { File(filesDir, "matcoach.db.bak") }

    // Only one picker can be open at a time, so one pending request is enough.
    private var pendingId = 0
    private var pendingBytes: ByteArray? = null

    private val saveDoc = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val uri = r.data?.data
        val bytes = pendingBytes
        pendingBytes = null
        val ok = uri != null && bytes != null && runCatching {
            contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }
        }.isSuccess
        answer(pendingId, ok, "")
    }
    private val openDoc = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val data = uri?.let { runCatching { contentResolver.openInputStream(it)!!.use { s -> s.readBytes() } }.getOrNull() }
        answer(pendingId, data != null, data?.let { Base64.encodeToString(it, Base64.NO_WRAP) } ?: "")
    }
    private val openTree = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri == null) { answer(pendingId, false, ""); return@registerForActivityResult }
        contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        prefs.edit().putString("tree", uri.toString()).apply()
        answer(pendingId, true, DocumentFile.fromTreeUri(this, uri)?.name ?: "your folder")
    }
    private var pendingHealth = "check"
    private val healthPermissions = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
        if (pendingHealth == "sync") runHealthSync(pendingId) else runHealthCheck(pendingId)
    }

    // ---- Bluetooth heart rate ----
    private val heart by lazy { HeartRate(this) { type, data -> event(type, data) } }
    private var afterBluetooth: (() -> Unit)? = null
    private val bluetoothPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        val run = afterBluetooth; afterBluetooth = null
        if (result.values.all { it }) run?.invoke()
        else event("hr.state", JSONObject().put("state", "off").put("error", "Mat Coach needs the Nearby devices permission to reach your watch. Allow it in the phone's app settings.").toString())
    }
    private fun withBluetooth(action: () -> Unit) {
        if (Build.VERSION.SDK_INT < 31) return event("hr.state", JSONObject().put("state", "off").put("error", "Live heart rate needs Android 12 or newer.").toString())
        val needed = arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_ADVERTISE)
        if (needed.all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            runCatching(action).onFailure { event("hr.state", JSONObject().put("state", "off").put("error", it.message ?: "Bluetooth failed.").toString()) }
        } else { afterBluetooth = { withBluetooth(action) }; bluetoothPermissions.launch(needed) }
    }
    /** Pushes an event to the web code. */
    private fun event(type: String, data: String) {
        web.post { web.evaluateJavascript("window.__matcoachEv&&window.__matcoachEv(${JSONObject.quote(type)},${JSONObject.quote(data)})", null) }
    }
    override fun onDestroy() {
        if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED) runCatching { heart.stop() }
        super.onDestroy()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        web.setBackgroundColor(0xff0d1022.toInt())
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            textZoom = 100
        }
        web.addJavascriptInterface(Bridge(), "MatCoach")
        web.webViewClient = object : WebViewClient() {
            // Every request for our own address is answered from the APK. Nothing else is loaded.
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                if (url.host != HOST) return WebResourceResponse("text/plain", "utf-8", 403, "Blocked", null, null)
                val path = url.path?.trimStart('/')?.ifEmpty { "index.html" } ?: "index.html"
                return try {
                    WebResourceResponse(mimeOf(path), if (path.endsWith(".wasm") || path.endsWith(".woff2")) null else "utf-8", assets.open(path))
                } catch (e: Exception) {
                    WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, null)
                }
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != HOST
        }
        setContentView(web)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("!!(window.__matcoachBack&&window.__matcoachBack())") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })
        if (savedInstanceState == null) web.loadUrl("https://$HOST/index.html")
        else web.restoreState(savedInstanceState)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    private fun mimeOf(path: String) = when (path.substringAfterLast('.')) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "wasm" -> "application/wasm"
        "woff2" -> "font/woff2"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "webp" -> "image/webp"
        else -> "application/octet-stream"
    }

    /** Sends the result of a slow bridge call back to the web code. */
    private fun answer(id: Int, ok: Boolean, data: String) {
        web.post { web.evaluateJavascript("window.__matcoachCb($id,$ok,${JSONObject.quote(data)})", null) }
    }

    private fun runHealthCheck(id: Int) {
        lifecycleScope.launch {
            val result = runCatching { HealthCheck.run(this@MainActivity) }
            answer(id, result.isSuccess, result.getOrElse { it.message ?: "Health Connect could not be read." })
        }
    }

    private fun runHealthSync(id: Int) {
        lifecycleScope.launch {
            val result = runCatching { HealthCheck.sync(this@MainActivity) }
            answer(id, result.isSuccess, result.getOrElse { it.message ?: "Health Connect could not be read." })
        }
    }

    /** Opens the first installed app whose name or package contains `query`. */
    private fun launchApp(query: String): Boolean {
        return try {
            val launchers = packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
            val hit = launchers.firstOrNull {
                val pkg = it.activityInfo.packageName
                pkg != packageName && (pkg.contains(query, true) || it.loadLabel(packageManager).toString().contains(query, true))
            } ?: return false
            startActivity(packageManager.getLaunchIntentForPackage(hit.activityInfo.packageName) ?: return false)
            true
        } catch (e: Exception) { false }
    }

    inner class Bridge {
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME

        // ---- the database file ----
        @JavascriptInterface fun loadDb(): String {
            val f = if (dbFile.exists()) dbFile else if (dbBackup.exists()) dbBackup else return ""
            return Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)
        }

        /** Writes to a temporary file first, so a crash part-way can never leave a half-written database. */
        @JavascriptInterface fun saveDb(b64: String): Boolean = synchronized(this) {
            try {
                val tmp = File(filesDir, "matcoach.db.tmp")
                FileOutputStream(tmp).use { it.write(Base64.decode(b64, Base64.DEFAULT)); it.fd.sync() }
                if (dbFile.exists()) { dbBackup.delete(); dbFile.renameTo(dbBackup) }
                tmp.renameTo(dbFile)
            } catch (e: Exception) { false }
        }

        @JavascriptInterface fun prefGet(key: String): String = prefs.getString("p.$key", "") ?: ""
        @JavascriptInterface fun prefSet(key: String, value: String) { prefs.edit().putString("p.$key", value).apply() }

        // ---- files ----
        @JavascriptInterface fun saveFile(id: Int, name: String, mime: String, b64: String) {
            pendingId = id
            pendingBytes = Base64.decode(b64, Base64.DEFAULT)
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name)
            runOnUiThread { runCatching { saveDoc.launch(intent) }.onFailure { answer(id, false, "") } }
        }
        @JavascriptInterface fun pickFile(id: Int) {
            pendingId = id
            runOnUiThread { runCatching { openDoc.launch(arrayOf("*/*")) }.onFailure { answer(id, false, "") } }
        }
        @JavascriptInterface fun pickBackupFolder(id: Int) {
            pendingId = id
            runOnUiThread { runCatching { openTree.launch(null) }.onFailure { answer(id, false, "") } }
        }

        /** Writes one backup file into the chosen folder and keeps only the newest `keep`. */
        @JavascriptInterface fun writeBackup(name: String, b64: String, keep: Int): String {
            return try {
                val tree = prefs.getString("tree", null) ?: return "No backup folder is chosen."
                val dir = DocumentFile.fromTreeUri(this@MainActivity, Uri.parse(tree))
                if (dir == null || !dir.canWrite()) return "The backup folder can no longer be reached. Choose it again."
                dir.findFile(name)?.delete()
                val file = dir.createFile("application/octet-stream", name) ?: return "Could not create the backup file."
                contentResolver.openOutputStream(file.uri)!!.use { it.write(Base64.decode(b64, Base64.DEFAULT)) }
                val pattern = Regex("""mat-coach-\d{4}-\d{2}-\d{2}\.mcbak""")
                dir.listFiles().filter { it.name?.matches(pattern) == true }.sortedByDescending { it.name }.drop(keep).forEach { it.delete() }
                "ok"
            } catch (e: Exception) { e.message ?: "The backup could not be written." }
        }

        // ---- other apps ----
        @JavascriptInterface fun openDdpy(): Boolean = launchApp("ddp")
        @JavascriptInterface fun openApp(query: String): Boolean = query.length >= 3 && launchApp(query)
        @JavascriptInterface fun copy(text: String) {
            (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Workout", text))
        }
        @JavascriptInterface fun vibrate(ms: Int) {
            @Suppress("DEPRECATION") val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
            if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createOneShot(ms.toLong(), VibrationEffect.DEFAULT_AMPLITUDE))
        }

        // ---- heart rate ----
        @JavascriptInterface fun hrScan() = runOnUiThread { withBluetooth { heart.scan() } }
        @JavascriptInterface fun hrConnect(address: String) = runOnUiThread { withBluetooth { heart.connect(address) } }
        @JavascriptInterface fun hrRelay(on: Boolean) = runOnUiThread { withBluetooth { heart.relay(on) } }
        @JavascriptInterface fun hrStop() = runOnUiThread {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            withBluetooth { heart.stop() }
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        // ---- Health Connect ----
        /** Reads sleep, food and steps. With prompt "1" it asks for permission when none has been given. */
        @JavascriptInterface fun healthSync(id: Int, prompt: String) {
            runOnUiThread {
                if (HealthConnectClient.getSdkStatus(this@MainActivity) != HealthConnectClient.SDK_AVAILABLE) return@runOnUiThread answer(id, false, "Health Connect is not available on this phone.")
                lifecycleScope.launch {
                    val granted = runCatching { HealthConnectClient.getOrCreate(this@MainActivity).permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
                    when {
                        granted.any { it in HealthCheck.PERMISSIONS } -> runHealthSync(id)
                        prompt == "1" -> { pendingId = id; pendingHealth = "sync"; runCatching { healthPermissions.launch(HealthCheck.PERMISSIONS) }.onFailure { answer(id, false, "Could not open the Health Connect permission screen.") } }
                        else -> answer(id, false, "Health Connect permission has not been given.")
                    }
                }
            }
        }
        @JavascriptInterface fun healthCheck(id: Int) {
            pendingId = id
            pendingHealth = "check"
            runOnUiThread {
                when (HealthConnectClient.getSdkStatus(this@MainActivity)) {
                    HealthConnectClient.SDK_AVAILABLE -> lifecycleScope.launch {
                        val granted = runCatching { HealthConnectClient.getOrCreate(this@MainActivity).permissionController.getGrantedPermissions() }.getOrDefault(emptySet())
                        if (granted.containsAll(HealthCheck.PERMISSIONS)) runHealthCheck(id)
                        else runCatching { healthPermissions.launch(HealthCheck.PERMISSIONS) }.onFailure { answer(id, false, "Could not open the Health Connect permission screen.") }
                    }
                    HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> answer(id, false, "Health Connect needs installing or updating from the Play Store first.")
                    else -> answer(id, false, "Health Connect is not available on this phone.")
                }
            }
        }
    }

    companion object { const val HOST = "matcoach.invalid" }
}
