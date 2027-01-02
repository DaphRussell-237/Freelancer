package com.example.gazdelivery;

import android.content.Context;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.view.ViewGroup;
import android.widget.LinearLayout;

import org.osmdroid.config.Configuration;
import org.osmdroid.events.MapEventsReceiver;
import org.osmdroid.tileprovider.tilesource.TileSourceFactory;
import org.osmdroid.util.GeoPoint;
import org.osmdroid.views.MapView;
import org.osmdroid.views.overlay.MapEventsOverlay;
import org.osmdroid.views.overlay.Marker;
import org.osmdroid.views.overlay.Polyline;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

/**
 * Small osmdroid (OpenStreetMap) wrapper used by the map picker and live
 * tracking screens. No Google Maps API key or Play Services required.
 */
public class OsmHelper {

    public static final double DEFAULT_LAT = 5.9631; // Bamenda fallback
    public static final double DEFAULT_LNG = 9.2388;

    private final MapView map;
    private final List<Marker> markers = new ArrayList<>();

    public OsmHelper(Context ctx, int heightDp) {
        // osmdroid needs a user-agent config before creating MapView.
        Configuration.getInstance().setUserAgentValue("GazDelivery/1.0");
        File cache = new File(ctx.getCacheDir(), "osmdroid");
        Configuration.getInstance().setOsmdroidTileCache(cache);
        Configuration.getInstance().setTileDownloadThreads((short) 4);

        map = new MapView(ctx);
        map.setTileSource(TileSourceFactory.MAPNIK);
        map.setMultiTouchControls(true);

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(ctx, heightDp));
        lp.setMargins(0, dp(ctx, 8), 0, dp(ctx, 8));
        map.setLayoutParams(lp);
        map.getController().setZoom(15.0);
    }

    public MapView view() { return map; }

    public void centerOn(double lat, double lng, double zoom) {
        map.getController().setZoom(zoom);
        map.getController().setCenter(new GeoPoint(lat, lng));
        map.invalidate();
    }

    /** Adds a labelled marker, replacing all previous markers. */
    public Marker setSingleMarker(double lat, double lng, String title) {
        clearMarkers();
        Marker m = makeMarker(lat, lng, title);
        markers.add(m);
        map.getOverlays().add(m);
        map.invalidate();
        return m;
    }

    public Marker addMarker(double lat, double lng, String title) {
        Marker m = makeMarker(lat, lng, title);
        markers.add(m);
        map.getOverlays().add(m);
        map.invalidate();
        return m;
    }

    private Marker makeMarker(double lat, double lng, String title) {
        Marker m = new Marker(map);
        m.setPosition(new GeoPoint(lat, lng));
        m.setTitle(title);
        m.setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM);
        return m;
    }

    public void clearMarkers() {
        for (Marker m : markers) map.getOverlays().remove(m);
        markers.clear();
        map.invalidate();
    }

    /** Tap anywhere on the map -> callback(lat, lng). Returns an overlay to add. */
    public MapEventsOverlay onTap(MapEventsReceiver r) {
        MapEventsOverlay o = new MapEventsOverlay(r);
        map.getOverlays().add(0, o);
        return o;
    }

    public void addRoute(List<GeoPoint> points) {
        if (points == null || points.size() < 2) return;
        Polyline line = new Polyline(map);
        line.setPoints(points);
        line.setColor(Color.rgb(232, 93, 4));
        line.setWidth(8f);
        map.getOverlays().add(line);
        map.invalidate();
    }

    public static int dp(Context c, int v) {
        return (int) (v * c.getResources().getDisplayMetrics().density + 0.5f);
    }

    public void onPause() { map.onPause(); }
    public void onResume() { map.onResume(); }
    public void onDestroy() { map.onDetach(); }
}