package com.circuitwizard.xiaoyanzhou;

import android.content.res.AssetManager;
import android.graphics.RectF;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

final class Library {
    record Chapter(String title, int page) {}
    record Link(int page, int destination, RectF bounds) {}
    record Material(String id, String asset, String fingerprint, String subject, String title,
                    int pages, List<Chapter> chapters, List<Link> links) {}

    static List<Material> read(AssetManager assets) throws IOException, JSONException {
        try (InputStream input = assets.open("catalog.json")) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            for (int read; (read = input.read(chunk)) != -1; ) {
                buffer.write(chunk, 0, read);
            }
            JSONArray entries = new JSONArray(new String(buffer.toByteArray(), StandardCharsets.UTF_8));
            List<Material> materials = new ArrayList<>();
            for (int i = 0; i < entries.length(); i++) {
                JSONObject entry = entries.getJSONObject(i);
                JSONArray rawChapters = entry.getJSONArray("sections");
                List<Chapter> chapters = new ArrayList<>();
                for (int n = 0; n < rawChapters.length(); n++) {
                    JSONArray chapter = rawChapters.getJSONArray(n);
                    chapters.add(new Chapter(chapter.getString(0), chapter.getInt(1) - 1));
                }
                JSONArray rawLinks = entry.getJSONArray("links");
                List<Link> links = new ArrayList<>();
                for (int n = 0; n < rawLinks.length(); n++) {
                    JSONArray link = rawLinks.getJSONArray(n);
                    RectF bounds = new RectF((float) link.getDouble(2), (float) link.getDouble(3),
                            (float) link.getDouble(4), (float) link.getDouble(5));
                    links.add(new Link(link.getInt(0), link.getInt(1), bounds));
                }
                materials.add(new Material(entry.getString("id"), entry.getString("asset"),
                        entry.getString("sha256"), entry.getString("subject"), entry.getString("title"),
                        entry.getInt("pages"), chapters, links));
            }
            return materials;
        }
    }
}
