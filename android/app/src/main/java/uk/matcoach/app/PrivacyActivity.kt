package uk.matcoach.app

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

/** Shown by Health Connect when the user asks how Mat Coach uses their health data. */
class PrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = TextView(this).apply {
            setPadding(48, 96, 48, 48)
            textSize = 17f
            text = "Mat Coach and your health data\n\n" +
                "Mat Coach only reads from Health Connect. It never writes to it.\n\n" +
                "What it reads stays on this phone. The app has no internet access, so it cannot send your data anywhere. " +
                "Backups are encrypted with your passphrase and are written only to a folder you choose.\n\n" +
                "You can remove its access at any time in Health Connect."
        }
        setContentView(ScrollView(this).apply { addView(text) })
    }
}
