package io.github.momologangame.mesia;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.LauncherApps;
import android.content.pm.LauncherActivityInfo;
import android.os.UserHandle;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebViewClient;
import android.widget.Toast;

public class MainActivity extends Activity {

    private WebView webView;
    private Bridge bridge;
    private ValueCallback<Uri[]> fileCallback;
    private static final int FILE_REQUEST = 42;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        request120Hz(window);
        window.setStatusBarColor(Color.parseColor("#0b0e17"));
        window.setNavigationBarColor(Color.parseColor("#0b0e17"));
        window.getDecorView().setSystemUiVisibility(0);

        webView = new WebView(this);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setBackgroundColor(Color.parseColor("#0b0e17"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setTextZoom(100);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri == null ? "" : uri.getScheme();
                if ("file".equalsIgnoreCase(scheme) || "about".equalsIgnoreCase(scheme)
                        || "data".equalsIgnoreCase(scheme)) return false;
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    openInAppFirst(uri.toString(), "");
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                try {
                    startActivityForResult(
                            Intent.createChooser(intent, "Choisis ton logo"), FILE_REQUEST);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        bridge = new Bridge();
        webView.addJavascriptInterface(bridge, "Android");
        setContentView(webView);

        webView.loadUrl("file:///android_asset/index.html");
        prewarmScan();
    }

    public class Bridge {
        @JavascriptInterface
        public void openUrl(final String url) {
            openUrl(url, "");
        }

        @JavascriptInterface
        public void openUrl(final String url, final String name) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openInAppFirst(url, name);
                }
            });
        }


        private String scanCache = null;
        private long scanCacheAt = 0;

        synchronized void invalidateScanCache() { scanCache = null; }

        // Scan asynchrone : le fil JS de la page ne bloque jamais pendant le scan.
        @JavascriptInterface
        public void scanAppsAsync() {
            Thread t = new Thread(new Runnable() {
                @Override public void run() {
                    final String json = scanApps();
                    runOnUiThread(new Runnable() {
                        @Override public void run() {
                            if (webView != null) {
                                webView.evaluateJavascript(
                                    "window.__mesiaScanResult && window.__mesiaScanResult("
                                        + JSONObject.quote(json) + ")", null);
                            }
                        }
                    });
                }
            });
            t.setPriority(Thread.MIN_PRIORITY + 2);
            t.start();
        }

        private void addEntry(JSONArray out, Set<String> seenExact,
                              String label, String pkg, boolean launchable, boolean enabled) {
            try {
                if (pkg == null || pkg.equals(getPackageName())) return;
                String lb = label == null ? "" : label.trim();
                String sig = pkg + "\n" + lb + "\n" + (launchable ? 1 : 0) + (enabled ? 1 : 0);
                if (!seenExact.add(sig)) return;
                JSONObject o = new JSONObject();
                o.put("label", lb);
                o.put("pkg", pkg);
                o.put("l", launchable ? 1 : 0);
                o.put("e", enabled ? 1 : 0);
                out.put(o);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public synchronized String scanApps() {
            long now = System.currentTimeMillis();
            if (scanCache != null && now - scanCacheAt < 20000) return scanCache;
            try {
                PackageManager pm = getPackageManager();
                JSONArray out = new JSONArray();
                Set<String> seenExact = new HashSet<>();
                int flags = PackageManager.MATCH_DISABLED_COMPONENTS
                        | PackageManager.MATCH_DISABLED_UNTIL_USED_COMPONENTS;
                // 1) Applis avec icone dans le lanceur, y compris icone desactivee
                //    ou masquee. On envoie le label de l'activite ET celui de
                //    l'appli : ils different parfois, le tri se fait cote JS.
                Intent main = new Intent(Intent.ACTION_MAIN);
                main.addCategory(Intent.CATEGORY_LAUNCHER);
                for (ResolveInfo info : pm.queryIntentActivities(main, flags)) {
                    try {
                        String pkg = info.activityInfo.packageName;
                        boolean enabled = info.activityInfo.applicationInfo.enabled;
                        addEntry(out, seenExact, String.valueOf(info.loadLabel(pm)), pkg, true, enabled);
                        addEntry(out, seenExact,
                                String.valueOf(pm.getApplicationLabel(info.activityInfo.applicationInfo)),
                                pkg, true, enabled);
                    } catch (Exception ignored) {
                    }
                }
                // 2) Autres profils : profil pro, applis duales/clonees, dossier
                //    securise. PackageManager seul ne les voit pas.
                try {
                    LauncherApps la = (LauncherApps) getSystemService(Context.LAUNCHER_APPS_SERVICE);
                    if (la != null) {
                        for (UserHandle profile : la.getProfiles()) {
                            try {
                                for (LauncherActivityInfo info : la.getActivityList(null, profile)) {
                                    try {
                                        addEntry(out, seenExact,
                                                String.valueOf(info.getLabel()),
                                                info.getApplicationInfo().packageName, true,
                                                info.getApplicationInfo().enabled);
                                    } catch (Exception ignored) {
                                    }
                                }
                            } catch (Exception ignored) {
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
                // 3) Toutes les applis installees, meme sans icone ni ecran de
                //    lancement (assistants, compagnons) et meme desactivees.
                //    Le JS n'accepte les non-lancables que si ce sont des IA de
                //    la liste reconnues a coup sur.
                try {
                    for (ApplicationInfo ai : pm.getInstalledApplications(flags)) {
                        try {
                            boolean launchable = pm.getLaunchIntentForPackage(ai.packageName) != null;
                            addEntry(out, seenExact,
                                    String.valueOf(pm.getApplicationLabel(ai)),
                                    ai.packageName, launchable, ai.enabled);
                        } catch (Exception ignored) {
                        }
                    }
                } catch (Exception ignored) {
                }
                scanCache = out.toString();
                scanCacheAt = now;
                return scanCache;
            } catch (Exception e) {
                return "[]";
            }
        }

        @JavascriptInterface
        public void openApp(final String pkg, final String url, final String name) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent launch = (pkg == null || !pkg.matches("[a-zA-Z0-9_.]+")) ? null
                                : getPackageManager().getLaunchIntentForPackage(pkg);
                        if (launch != null) {
                            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                    | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                            startActivity(launch);
                            return;
                        }
                    } catch (Exception ignored) {
                    }
                    openInAppFirst(url, name);
                }
            });
        }

        @JavascriptInterface
        public boolean copyText(final String text) {
            if (text == null) return false;
            try {
                ClipboardManager clipboard =
                        (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard == null) return false;
                clipboard.setPrimaryClip(ClipData.newPlainText("prompt", text));
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    // Ouvre directement l'application installée, sans passer par le site.
    private void openInAppFirst(String url, String name) {
        String[] pkgs = packagesFor(url, name);
        if (pkgs != null) {
            // 1) Lancer l'application directement (ChatGPT, Claude, Gemini...),
            //    variantes regionales comprises (OneChat, Kling, Hailuo, Qwen)
            for (String pkg : pkgs) {
                try {
                    Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
                    if (launch != null) {
                        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                        startActivity(launch);
                        return;
                    }
                } catch (Exception ignored) {
                }
            }
            // 2) App présente mais sans écran de lancement visible : intent explicite
            for (String pkg : pkgs) {
                try {
                    Intent explicit = new Intent(Intent.ACTION_MAIN);
                    explicit.addCategory(Intent.CATEGORY_LAUNCHER);
                    explicit.setPackage(pkg);
                    explicit.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(explicit);
                    return;
                } catch (Exception ignored) {
                }
            }
        }
        // 3) Repli seulement si l'application n'est pas installée : le site
        if (url == null || url.trim().isEmpty()) {
            Toast.makeText(this, "Application introuvable et pas de lien enregistré", Toast.LENGTH_SHORT).show();
            return;
        }
        String scheme = Uri.parse(url.trim()).getScheme();
        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {
            Toast.makeText(this, "Lien non valide", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Impossible d'ouvrir ce lien", Toast.LENGTH_SHORT).show();
        }
    }

    private boolean hostIs(String host, String domain) {
        return host.equals(domain) || host.endsWith("." + domain);
    }

    // Packages a essayer, dans l'ordre : officiel puis variantes connues.
    private String[] packagesFor(String url, String name) {
        String primary = packageFor(url, name);
        if (primary == null) return null;
        if (primary.equals("app.theonechat.onechatai"))
            return new String[]{primary, "com.onechat.aipaywall"};
        if (primary.equals("kling.ai.video.chat"))
            return new String[]{primary, "com.kwai.kling"};
        if (primary.equals("ai.hailuo.video"))
            return new String[]{primary, "com.hailuoai.video"};
        if (primary.equals("ai.qwenlm.chat.android"))
            return new String[]{primary, "com.tongyi.intl"};
        return new String[]{primary};
    }

    private String packageFor(String url, String name) {
        String host = "";
        try {
            String parsed = Uri.parse(url == null ? "" : url.trim()).getHost();
            if (parsed != null) host = parsed.toLowerCase();
        } catch (Exception ignored) {
        }
        String n = name == null ? "" : name.trim().toLowerCase();
        if (hostIs(host, "chatgpt.com") || hostIs(host, "openai.com") || n.equals("chatgpt")) return "com.openai.chatgpt";
        if (hostIs(host, "claude.ai") || n.equals("claude")) return "com.anthropic.claude";
        if (hostIs(host, "capcut.com") || n.equals("capcut")) return "com.lemon.lvoverseas";
        if (host.equals("gemini.google.com") || n.equals("gemini")) return "com.google.android.apps.bard";
        if (host.equals("copilot.microsoft.com") || n.equals("copilot")) return "com.microsoft.copilot";
        if (hostIs(host, "perplexity.ai") || n.equals("perplexity")) return "ai.perplexity.app.android";
        if (hostIs(host, "deepseek.com") || n.equals("deepseek")) return "com.deepseek.chat";
        if (hostIs(host, "canva.com") || n.equals("canva")) return "com.canva.editor";
        if (hostIs(host, "notion.so") || hostIs(host, "notion.site") || n.equals("notion")) return "notion.id";
        if (hostIs(host, "character.ai") || n.equals("character.ai") || n.equals("character")) return "ai.character.app";
        if (hostIs(host, "poe.com") || n.equals("poe")) return "com.quora.poe";
        if (hostIs(host, "grok.com") || n.equals("grok")) return "ai.x.grok";
        if (hostIs(host, "mistral.ai") || n.equals("mistral") || n.equals("mistral ai") || n.equals("le chat")) return "ai.mistral.chat";
        if (hostIs(host, "meta.ai") || n.equals("meta ai")) return "com.facebook.stella";
        if (hostIs(host, "qwen.ai") || n.equals("qwen")) return "ai.qwenlm.chat.android";
        if (hostIs(host, "kimi.com") || hostIs(host, "moonshot.ai") || n.equals("kimi")) return "com.moonshot.kimichat";
        if (hostIs(host, "pixverse.ai") || n.equals("pixverse")) return "com.pixverseai.pixverse";
        if (hostIs(host, "kling.ai") || hostIs(host, "klingai.com") || n.equals("kling ai") || n.equals("kling")) return "kling.ai.video.chat";
        if (hostIs(host, "runwayml.com") || n.equals("runway")) return "com.runwayml.prod";
        if (hostIs(host, "hailuoai.video") || n.equals("hailuo")) return "ai.hailuo.video";
        if (hostIs(host, "leonardo.ai") || n.equals("leonardo")) return "ai.leonardo.leonardo";
        if (hostIs(host, "suno.com") || n.equals("suno")) return "com.suno.android";
        if (hostIs(host, "elevenlabs.io") || n.equals("elevenlabs")) return "io.elevenlabs.coreapp";
        if (n.equals("onechat ai") || n.equals("onechat")) return "app.theonechat.onechatai";
        if (n.equals("grokbot") || n.equals("grok bot")) return "ai.x.grok.bot";
        return null;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQUEST && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0
                        && data.getClipData().getItemAt(0).getUri() != null) {
                    result = new Uri[]{data.getClipData().getItemAt(0).getUri()};
                }
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) { webView.onPause(); webView.pauseTimers(); }
    }

    // Pre-chauffe le scan des applis hors du fil JS : la page ne bloque pas dessus.
    private void prewarmScan() {
        if (bridge == null) return;
        Thread t = new Thread(new Runnable() {
            @Override public void run() { bridge.scanApps(); }
        });
        t.setPriority(Thread.MIN_PRIORITY + 2);
        t.start();
    }

    // Demande le mode d'affichage le plus rapide (120 Hz sur le Fold8) :
    // sans ca, Android peut plafonner la WebView a 60 Hz en mode adaptatif.
    private void request120Hz(Window window) {
        try {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.preferredRefreshRate = 120f;
            Display display = getWindowManager().getDefaultDisplay();
            if (display != null) {
                Display.Mode current = display.getMode();
                Display.Mode best = null;
                for (Display.Mode mode : display.getSupportedModes()) {
                    if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                            && mode.getPhysicalHeight() == current.getPhysicalHeight()
                            && mode.getRefreshRate() > 60f
                            && (best == null || mode.getRefreshRate() > best.getRefreshRate())) {
                        best = mode;
                    }
                }
                if (best != null) lp.preferredDisplayModeId = best.getModeId();
            }
            window.setAttributes(lp);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (bridge != null) { bridge.invalidateScanCache(); prewarmScan(); }
        if (webView != null) { webView.onResume(); webView.resumeTimers(); }
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.removeJavascriptInterface("Android");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        // Ferme d'abord une fenêtre ouverte dans la page, sinon quitte l'app.
        if (webView == null) { finish(); return; }
        webView.evaluateJavascript(
                "(function(){try{return window.handleBack ? handleBack() : 'none';}catch(e){return 'closed';}})()",
                value -> {
                    if (value == null || !value.contains("closed")) {
                        finish();
                    }
                });
    }
}
