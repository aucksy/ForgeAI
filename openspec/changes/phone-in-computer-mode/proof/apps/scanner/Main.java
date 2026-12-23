package qa.scanner;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.*;

/** A tiny QR scanner that shows the page itself. mode A opens other apps, B has no code for them (WebView's own way),
 *  C opens them only from the main page, I opens intent:// only, J the same and a plain Play link when the app is missing, L loads every address in its own page, T opens a Chrome Custom Tab. ua=pc: it calls itself a computer. */
public class Main extends Activity {
  static final String PC = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
  WebView web;

  @Override protected void onCreate(Bundle b) { super.onCreate(b); open(getIntent()); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); open(i); }

  void open(Intent i) {
    final String mode = String.valueOf(i.getStringExtra("mode"));
    String url = i.getStringExtra("url");
    if (url == null) return;
    if (mode.equals("T")) {
      Bundle x = new Bundle();
      x.putBinder("android.support.customtabs.extra.SESSION", null);
      startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage("com.android.chrome").putExtras(x));
      return;
    }
    if (web != null) web.destroy();
    web = new WebView(this);
    web.setFitsSystemWindows(true);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    if ("pc".equals(i.getStringExtra("ua"))) { s.setUserAgentString(PC); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true); }
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        String u = r.getUrl().toString();
        Log.i("F480", "ask main=" + r.isForMainFrame() + " gesture=" + r.hasGesture() + " " + u);
        if (u.startsWith("http://") || u.startsWith("https://")) return false;
        if (mode.equals("B")) return false;
        if (mode.equals("L")) { v.loadUrl(u); return true; }
        if ((mode.equals("I") || mode.equals("J")) && !u.startsWith("intent:")) return false;
        if (mode.equals("C") && !r.isForMainFrame()) return false;
        try {
          Intent x = u.startsWith("intent:") ? Intent.parseUri(u, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, r.getUrl());
          x.addCategory(Intent.CATEGORY_BROWSABLE);
          x.setComponent(null);
          x.setSelector(null);
          try {
            startActivity(x);
            Log.i("F480", "started " + u);
          } catch (ActivityNotFoundException e) {
            String f = x.getStringExtra("browser_fallback_url");
            Log.i("F480", "no app for " + u + " fallback=" + f);
            if (mode.equals("J") && x.getPackage() != null) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + x.getPackage())));
            else if (f != null && r.isForMainFrame()) v.loadUrl(f);
          }
        } catch (Exception e) { Log.i("F480", "failed " + e); }
        return true;
      }
      @Override public void onPageFinished(WebView v, String u) { Log.i("F480", "finished " + u + " title=" + v.getTitle()); }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        Log.i("F480", "error main=" + r.isForMainFrame() + " " + e.getErrorCode() + " " + e.getDescription() + " " + r.getUrl());
      }
    });
    Log.i("F480", "open mode=" + mode + " " + url);
    web.loadUrl(url);
  }
}
