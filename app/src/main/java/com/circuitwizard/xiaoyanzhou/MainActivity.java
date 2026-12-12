package com.circuitwizard.xiaoyanzhou;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String PREFS_NAME = "zhengying_recite_prefs";
    private static final String KEY_STATE = "app_state_json";

    private static final int READ_PDF = 7;
    private WebView webView;
    private boolean studyReady;
    private Intent pendingStudy;
    private long lastBackPressMs = 0L;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#FAF7F2"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setTextZoom(100);

        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                studyReady = true;
                deliverPage();
            }
        });
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        setContentView(webView);
        if (Build.VERSION.SDK_INT >= 35) {
            webView.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        applySystemBars("#FAF7F2", true);
        webView.requestApplyInsets();
        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.evaluateJavascript("window.refreshDailyStudyClock && window.refreshDailyStudyClock()", null);
        }
    }

    private void applySystemBars(final String hexColor, final boolean darkIcons) {
        runOnUiThread(() -> {
            try {
                int color = Color.parseColor(hexColor);
                Window window = getWindow();
                window.setStatusBarColor(color);
                window.setNavigationBarColor(color);
                webView.setBackgroundColor(color);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = window.getInsetsController();
                    if (controller != null) {
                        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        controller.setSystemBarsAppearance(darkIcons ? mask : 0, mask);
                    }
                } else {
                    View decor = window.getDecorView();
                    int flags = decor.getSystemUiVisibility();
                    if (darkIcons) {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    } else {
                        flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                    }
                    decor.setSystemUiVisibility(flags);
                }
            } catch (Exception ignored) {
            }
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){ return window.handleAndroidBack ? window.handleAndroidBack() : false; })()",
                value -> {
                    if ("true".equals(value)) {
                        return;
                    }
                    long now = System.currentTimeMillis();
                    if (now - lastBackPressMs < 2000) {
                        finish();
                    } else {
                        lastBackPressMs = now;
                        Toast.makeText(MainActivity.this, "再按一次返回退出", Toast.LENGTH_SHORT).show();
                    }
                }
        );
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == READ_PDF && result == RESULT_OK && data != null) {
            pendingStudy = data;
            deliverPage();
        }
    }

    private void deliverPage() {
        if (!studyReady || pendingStudy == null) return;
        String material = pendingStudy.getStringExtra("material");
        int page = pendingStudy.getIntExtra("page", 0);
        pendingStudy = null;
        if (material != null && page > 0) {
            webView.evaluateJavascript("window.studyFromPage(" + JSONObject.quote(material) + "," + page + ")", null);
        }
    }

    public class AndroidBridge {
        @JavascriptInterface
        public int readingPage(String material) {
            return getSharedPreferences("reading-progress", MODE_PRIVATE).getInt(material, -1) + 1;
        }

        @JavascriptInterface
        public void readWithCards(String material, int page, String linkedPages) {
            if (!("politics-english".equals(material) || "math2".equals(material)
                    || "circuit840".equals(material) || "circuit-handbook".equals(material))) {
                return;
            }
            runOnUiThread(() -> startActivityForResult(new Intent(MainActivity.this, PdfActivity.class)
                    .putExtra("material", material).putExtra("page", Math.max(0, page))
                    .putExtra("linkedPages", linkedPages), READ_PDF));
        }

        @JavascriptInterface
        public String loadState() {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            return prefs.getString(KEY_STATE, "");
        }

        @JavascriptInterface
        public void saveState(String json) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_STATE, json).apply();
        }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                }
            });
        }

        @JavascriptInterface
        public void setSystemBars(String hexColor, boolean darkIcons) {
            applySystemBars(hexColor, darkIcons);
        }

        @JavascriptInterface
        public void copyToClipboard(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setPrimaryClip(ClipData.newPlainText("progress_backup", text));
                }
            });
        }
    }
}
