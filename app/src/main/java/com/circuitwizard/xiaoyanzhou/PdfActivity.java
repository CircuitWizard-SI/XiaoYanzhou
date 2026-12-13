package com.circuitwizard.xiaoyanzhou;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.pdf.PdfRenderer;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONException;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Collections;
import java.util.List;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public final class PdfActivity extends Activity {
    private static final int PAPER = 0xfff5f1e8;
    private static final int FOREST = 0xff8b4430;
    private static final int INK = 0xff382820;
    private static final int MUTED = 0xff776155;
    private static final int RULE = 0xffe2d9c8;
    private static final int GOLD = 0xfff4d49c;
    private static final int WHITE = Color.WHITE;
    private static final int[] TINTS = {0xffe8eee7, 0xffebeaf3, 0xfff2e9db};
    private final Set<Integer> linkedPages = new HashSet<>();

    private final ExecutorService renderer = Executors.newSingleThreadExecutor();
    private final AtomicInteger request = new AtomicInteger();
    private List<Library.Material> materials = Collections.emptyList();
    private SharedPreferences progress;
    private Library.Material active;
    private int pageNumber;
    private PageView pageView;
    private TextView pageStatus, previous, next, loading, cards, correction;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        progress = getSharedPreferences("reading-progress", MODE_PRIVATE);
        try {
            materials = Library.read(getAssets());
        } catch (Exception error) {
            android.util.Log.e("XiaoYanzhou", "Cannot open material catalog", error);
            LinearLayout root = screen();
            root.addView(label("资料目录读取失败，请重新安装小研舟。", 17, INK, true));
            return;
        }
        String linked = getIntent().getStringExtra("linkedPages");
        if (linked != null) {
            try {
                JSONArray pages = new JSONArray(linked);
                for (int i = 0; i < pages.length(); i++) linkedPages.add(pages.getInt(i));
            } catch (JSONException badIndex) {
                android.util.Log.w("XiaoYanzhou", "Invalid study page index", badIndex);
            }
        }
        if (state != null) {
            String materialId = state.getString("material");
            for (Library.Material material : materials) {
                if (material.id().equals(materialId)) {
                    open(material, state.getInt("page"));
                    return;
                }
            }
        }
        String requested = getIntent().getStringExtra("material");
        for (Library.Material material : materials) {
            if (material.id().equals(requested)) {
                int page = getIntent().getIntExtra("page", 0);
                open(material, page > 0 ? page - 1 : progress.getInt(requested, 0));
                return;
            }
        }
        home();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        if (active != null) {
            state.putString("material", active.id());
            state.putInt("page", pageNumber);
        }
        super.onSaveInstanceState(state);
    }

    @Override public void onBackPressed() {
        if (active != null && !getIntent().hasExtra("material")) home();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        request.incrementAndGet();
        renderer.shutdownNow();
        super.onDestroy();
    }

    private LinearLayout screen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(PAPER);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(root);
        root.requestApplyInsets();
        return root;
    }

    private ImageView bear() {
        ImageView sticker = new ImageView(this);
        sticker.setImageResource(R.drawable.bear);
        sticker.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        return sticker;
    }

    private void home() {
        request.incrementAndGet();
        active = null;
        pageView = null;
        LinearLayout root = screen();
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, -1));
        LinearLayout content = column();
        content.setPadding(dp(20), dp(16), dp(20), dp(22));
        scroll.addView(content, new ScrollView.LayoutParams(-1, -2));

        LinearLayout hero = column();
        hero.setPadding(dp(19), dp(18), dp(19), dp(18));
        hero.setBackground(shape(FOREST, 19, Color.TRANSPARENT));
        hero.addView(bear(), new LinearLayout.LayoutParams(dp(40), dp(40)));
        hero.addView(label("考前最小背诵范围", 15, GOLD, true));
        add(hero, label("小研舟", 34, WHITE, true), 5);
        int pages = materials.stream().mapToInt(Library.Material::pages).sum();
        add(hero, label(materials.size() + " 份重点资料 · " + pages + " 页", 14, 0xffe0ece4, false), 6);
        content.addView(hero);

        TextView heading = label("重中之重", 21, INK, true);
        add(content, heading, 19);
        for (int i = 0; i < materials.size(); i++) {
            Library.Material material = materials.get(i);
            int saved = progress.getInt(material.id(), 0);
            LinearLayout tile = new LinearLayout(this);
            tile.setGravity(Gravity.CENTER_VERTICAL);
            tile.setPadding(dp(13), dp(13), dp(11), dp(13));
            tile.setBackground(clickable(WHITE, 14, RULE));
            tile.setFocusable(true);
            tile.setOnClickListener(view -> open(material, saved));

            TextView mark = label(material.subject().substring(0, 1), 20, FOREST, true);
            mark.setGravity(Gravity.CENTER);
            mark.setBackground(shape(TINTS[i % TINTS.length], 11, Color.TRANSPARENT));
            tile.addView(mark, new LinearLayout.LayoutParams(dp(43), dp(43)));
            LinearLayout names = column();
            names.setPadding(dp(12), 0, dp(7), 0);
            names.addView(label(material.subject(), 13, FOREST, true));
            add(names, label(material.title(), 18, INK, true), 2);
            String state = progress.contains(material.id()) ? "继续第 " + (saved + 1) + " 页" : "打开资料";
            add(names, label(material.pages() + " 页 · " + state, 12, MUTED, false), 4);
            tile.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
            tile.addView(label("›", 28, FOREST, false));
            add(content, tile, 9);
        }
        add(content, label("PDF 原件已内置，可离线阅读。", 12, MUTED, false), 14);
    }

    private void open(Library.Material material, int page) {
        active = material;
        pageNumber = Math.max(0, Math.min(material.pages() - 1, page));
        LinearLayout root = screen();
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(8), dp(5), dp(8), dp(5));
        toolbar.addView(action("返回", this::onBackPressed), new LinearLayout.LayoutParams(-2, dp(48)));
        if (getResources().getConfiguration().screenWidthDp >= 360) {
            toolbar.addView(bear(), new LinearLayout.LayoutParams(dp(28), dp(28)));
        }
        LinearLayout title = column();
        title.setPadding(dp(5), 0, dp(5), 0);
        title.addView(label(material.subject(), 12, FOREST, true));
        TextView name = label(material.title(), 15, INK, true);
        name.setMaxLines(2);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        title.addView(name);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        cards = action("本页卡片", () -> {
            setResult(RESULT_OK, new Intent().putExtra("material", material.id())
                    .putExtra("page", pageNumber + 1));
            finish();
        });
        cards.setBackground(clickable(0xfff8ece7, 10, Color.TRANSPARENT));
        toolbar.addView(cards, new LinearLayout.LayoutParams(-2, dp(42)));
        toolbar.addView(action("目录", this::chapters), new LinearLayout.LayoutParams(-2, dp(48)));
        root.addView(toolbar);
        correction = label("", 13, FOREST, false);
        correction.setBackgroundColor(0xfffff0d7);
        correction.setPadding(dp(12), dp(5), dp(12), dp(5));
        root.addView(correction);

        FrameLayout holder = new FrameLayout(this);
        pageView = new PageView(this, new PageView.Navigation() {
            @Override public void turn(int direction) { showPage(pageNumber + direction); }

            @Override public void followLink(float x, float y) {
                for (Library.Link link : material.links()) {
                    if (link.page() == pageNumber && link.bounds().contains(x, y)) {
                        showPage(link.destination());
                        return;
                    }
                }
            }
        });
        holder.addView(pageView, new FrameLayout.LayoutParams(-1, -1));
        loading = label("正在打开原件…", 15, MUTED, false);
        loading.setGravity(Gravity.CENTER);
        holder.addView(loading, new FrameLayout.LayoutParams(-1, -1));
        root.addView(holder, new LinearLayout.LayoutParams(-1, 0, 1));

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER_VERTICAL);
        controls.setPadding(dp(8), dp(4), dp(8), dp(4));
        previous = action("上一页", () -> showPage(pageNumber - 1));
        next = action("下一页", () -> showPage(pageNumber + 1));
        pageStatus = action("", this::pagePicker);
        TextView zoom = action("缩放", () -> pageView.toggleZoom());
        controls.addView(previous, new LinearLayout.LayoutParams(-2, dp(48)));
        controls.addView(pageStatus, new LinearLayout.LayoutParams(0, dp(48), 1));
        controls.addView(zoom, new LinearLayout.LayoutParams(-2, dp(48)));
        controls.addView(next, new LinearLayout.LayoutParams(-2, dp(48)));
        root.addView(controls);
        showPage(pageNumber);
    }

    private void chapters() {
        Library.Material material = active;
        String[] choices = material.chapters().stream()
                .map(c -> c.title() + "　·　第 " + (c.page() + 1) + " 页").toArray(String[]::new);
        new AlertDialog.Builder(this).setTitle("章节目录")
                .setItems(choices, (dialog, which) -> showPage(material.chapters().get(which).page()))
                .setNegativeButton("关闭", null).show();
    }

    private void pagePicker() {
        String[] choices = new String[active.pages()];
        for (int i = 0; i < choices.length; i++) choices[i] = "第 " + (i + 1) + " 页";
        new AlertDialog.Builder(this).setTitle("跳到指定页")
                .setSingleChoiceItems(choices, pageNumber, (dialog, which) -> {
                    dialog.dismiss();
                    showPage(which);
                }).setNegativeButton("关闭", null).show();
    }

    private String outlineNote(int page) {
        switch (page) {
            case 3: return "旧提纲勘误 · 008 只背前两项，010 普遍性寓于特殊性，014 所有权与控制权分离对应私人股份资本所有制。";
            case 4: return "旧提纲提示 · 工资是劳动力的价值或价格。生产价格仍随价值变化，各部门利润与本部门剩余价值不一定相等。";
            case 7: return "旧提纲提示 · 边疆危机早于甲午战败。郑观应主张君民共主。三民主义的三项名称是民族、民权、民生。";
            case 8: return "旧提纲提示 · 抗日民族统一战线的方针是发展进步势力、争取中间势力、孤立顽固势力。";
            case 9: return "旧提纲勘误 · 早期马克思主义者初步形成结合思想。1938 年明确提出中国化命题。“从一开始”对应改革开放的社会主义方向。";
            default: return "";
        }
    }

    private void showPage(int page) {
        Library.Material material = active;
        if (material == null || page < 0 || page >= material.pages()) return;
        pageNumber = page;
        String note = "politics-english".equals(material.id()) ? outlineNote(page + 1) : "";
        correction.setText(note);
        correction.setVisibility(note.isEmpty() ? View.GONE : View.VISIBLE);
        cards.setVisibility(linkedPages.contains(page + 1) ? View.VISIBLE : View.GONE);
        pageStatus.setText((page + 1) + " / " + material.pages());
        pageStatus.setContentDescription("跳页，第 " + (page + 1) + " 页，共 " + material.pages() + " 页");
        enable(previous, page > 0);
        enable(next, page + 1 < material.pages());
        pageView.setBitmap(null);
        pageView.setContentDescription(material.subject() + "，第 " + (page + 1) + " 页原件");
        loading.setText("正在打开原件…");
        loading.setOnClickListener(null);
        loading.setVisibility(View.VISIBLE);
        int ticket = request.incrementAndGet();
        renderer.execute(() -> {
            if (request.get() != ticket) return;
            try {
                Bitmap image = render(material, page);
                runOnUiThread(() -> {
                    if (request.get() != ticket || isFinishing()) {
                        image.recycle();
                        return;
                    }
                    pageView.setBitmap(image);
                    loading.setVisibility(View.GONE);
                    progress.edit().putInt(material.id(), page).apply();
                });
            } catch (Exception error) {
                android.util.Log.e("XiaoYanzhou", "PDF render failed", error);
                runOnUiThread(() -> {
                    if (request.get() != ticket || isFinishing()) return;
                    loading.setText("此页读取失败，点击重试");
                    loading.setOnClickListener(view -> {
                        loading.setText("正在打开原件…");
                        loading.setOnClickListener(null);
                        showPage(page);
                    });
                });
            }
        });
    }

    private Bitmap render(Library.Material material, int pageNumber) throws IOException {
        File directory = new File(getCacheDir(), "originals");
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create PDF cache");
        File pdf = new File(directory, material.id() + "-" + material.fingerprint() + ".pdf");
        if (!pdf.isFile()) {
            File temp = File.createTempFile(material.id(), ".part", directory);
            try (InputStream input = getAssets().open(material.asset())) {
                Files.copy(input, temp.toPath(), StandardCopyOption.REPLACE_EXISTING);
                Files.move(temp.toPath(), pdf.toPath(), StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temp.toPath());
            }
        }
        ParcelFileDescriptor descriptor = ParcelFileDescriptor.open(pdf, ParcelFileDescriptor.MODE_READ_ONLY);
        PdfRenderer pdfRenderer;
        try {
            pdfRenderer = new PdfRenderer(descriptor);
        } catch (RuntimeException | IOException error) {
            descriptor.close();
            throw error;
        }
        try (PdfRenderer document = pdfRenderer; PdfRenderer.Page page = document.openPage(pageNumber)) {
            int width = 1900;
            int height = Math.round(width * (page.getHeight() / (float) page.getWidth()));
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            bitmap.eraseColor(Color.WHITE);
            page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            return bitmap;
        }
    }

    private void enable(TextView control, boolean enabled) {
        control.setEnabled(enabled);
        control.setAlpha(enabled ? 1 : .38f);
    }

    private TextView action(String text, Runnable callback) {
        TextView view = label(text, 14, FOREST, true);
        view.setGravity(Gravity.CENTER);
        view.setMinWidth(dp(51));
        view.setPadding(dp(8), 0, dp(8), 0);
        view.setBackground(clickable(PAPER, 10, Color.TRANSPARENT));
        view.setFocusable(true);
        view.setOnClickListener(clicked -> callback.run());
        return view;
    }

    private TextView label(String text, float size, int color, boolean bold) {
        TextView label = new TextView(this);
        label.setText(text);
        label.setTextSize(size);
        label.setTextColor(color);
        if (bold) label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return label;
    }

    private LinearLayout column() {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        return view;
    }

    private void add(LinearLayout parent, View child, int margin) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(margin);
        parent.addView(child, params);
    }

    private GradientDrawable shape(int color, int radius, int border) {
        GradientDrawable background = new GradientDrawable();
        background.setColor(color);
        background.setCornerRadius(dp(radius));
        if (border != Color.TRANSPARENT) background.setStroke(dp(1), border);
        return background;
    }

    private RippleDrawable clickable(int color, int radius, int border) {
        return new RippleDrawable(ColorStateList.valueOf(0x191b463d),
                shape(color, radius, border), null);
    }

    private int dp(float size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }
}
