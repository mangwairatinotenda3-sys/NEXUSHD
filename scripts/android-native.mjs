/* Adds the small native pieces the Android app needs, after "npx cap add android"
   has made the Android project:
   - picture-in-picture: a tiny plugin ("Pip") and a MainActivity that opens the
     small video window when the person leaves the app while a film plays
   - background downloads: a small foreground service ("DownloadService") with a
     progress notification keeps NexusHD running while films download
   - push notifications: copies google-services.json (from the Firebase console)
     into the Android project and sets the default icon and channel
   - app permissions: a tiny plugin ("AppSettings") that opens the phone's notification
     settings for NexusHD, used by Settings > Permissions
   - gallery: a small plugin ("Gallery") that saves downloaded films into the phone's
     Movies folder and lists the videos in the phone's gallery for Videos on this phone
   - the app opens in portrait on phones
   Run from the repository folder: node scripts/android-native.mjs */
import fs from 'node:fs';
import path from 'node:path';

const root = 'android/app/src/main';

function findFile(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(full, name);
      if (hit) return hit;
    } else if (entry.name === name) {
      return full;
    }
  }
  return null;
}

const mainActivity = findFile(path.join(root, 'java'), 'MainActivity.java');
if (!mainActivity) {
  console.log('MainActivity.java not found, the native pieces are skipped');
  process.exit(0);
}

const original = fs.readFileSync(mainActivity, 'utf8');
const pkg = /^\s*package\s+([\w.]+)\s*;/m.exec(original)?.[1];
if (!pkg) {
  console.log('Could not read the package name, the native pieces are skipped');
  process.exit(0);
}

const plugin = `package ${pkg};

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Rational;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Picture-in-picture for the video player. */
@CapacitorPlugin(name = "Pip")
public class PipPlugin extends Plugin {
    // true while a film is playing: leaving the app then opens the small window
    public static volatile boolean armed = false;

    public static boolean enterNow(Activity activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        try {
            PictureInPictureParams params = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(16, 9))
                .build();
            return activity.enterPictureInPictureMode(params);
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        boolean ok = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && getActivity().getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        JSObject result = new JSObject();
        result.put("supported", ok);
        call.resolve(result);
    }

    @PluginMethod
    public void setArmed(PluginCall call) {
        armed = Boolean.TRUE.equals(call.getBoolean("armed", false));
        call.resolve();
    }

    @PluginMethod
    public void enter(final PluginCall call) {
        getActivity().runOnUiThread(new Runnable() {
            @Override
            public void run() {
                JSObject result = new JSObject();
                result.put("entered", enterNow(getActivity()));
                call.resolve(result);
            }
        });
    }
}
`;

const service = `package ${pkg};

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/* Keeps NexusHD alive while films download, and shows the progress. */
public class DownloadService extends Service {
    static final String CHANNEL = "nexushd_download_service";
    static final int NOTIFICATION_ID = 4711;
    public static volatile boolean running = false;

    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    static Notification build(Context context, String title, String text, int progress) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, "Downloads in progress", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Shows while films are downloading");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }

        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        PendingIntent tap = null;
        if (open != null) {
            open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            tap = PendingIntent.getActivity(context, 0, open, flags);
        }

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(context, CHANNEL)
            : new Notification.Builder(context);
        builder
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title)
            .setContentText(text)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setContentIntent(tap);
        if (progress >= 0) builder.setProgress(100, progress, false);
        else builder.setProgress(0, 0, true);
        return builder.build();
    }

    static void post(Context context, String title, String text, int progress) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(NOTIFICATION_ID, build(context, title, text, progress));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent != null && intent.getStringExtra("title") != null ? intent.getStringExtra("title") : "Downloading";
        String text = intent != null && intent.getStringExtra("text") != null ? intent.getStringExtra("text") : "Starting…";
        int progress = intent != null ? intent.getIntExtra("progress", -1) : -1;
        Notification notification = build(this, title, text, progress);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        running = true;

        try {
            if (wake == null) {
                PowerManager power = (PowerManager) getSystemService(Context.POWER_SERVICE);
                wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "nexushd:downloads");
                wake.setReferenceCounted(false);
                wake.acquire(6 * 60 * 60 * 1000L);
            }
            if (wifi == null) {
                WifiManager manager = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                wifi = manager.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "nexushd:downloads");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            }
        } catch (Exception ignored) {
            // the downloads still run, the phone may just sleep sooner
        }
        return START_NOT_STICKY;
    }

    // Android 15 limits how long a data transfer service may run in one go
    public void onTimeout(int startId, int fgsType) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        try {
            if (wake != null && wake.isHeld()) wake.release();
            if (wifi != null && wifi.isHeld()) wifi.release();
        } catch (Exception ignored) {
        }
        wake = null;
        wifi = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;

const servicePlugin = `package ${pkg};

import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Starts, updates and stops the "Downloading" notification service. */
@CapacitorPlugin(name = "DownloadService")
public class DownloadServicePlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        Context context = getContext();
        Intent intent = new Intent(context, DownloadService.class);
        intent.putExtra("title", call.getString("title", "Downloading"));
        intent.putExtra("text", call.getString("text", ""));
        intent.putExtra("progress", call.getInt("progress", -1));
        try {
            ContextCompat.startForegroundService(context, intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not start the download service");
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        DownloadService.post(
            getContext(),
            call.getString("title", "Downloading"),
            call.getString("text", ""),
            call.getInt("progress", -1)
        );
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        context.stopService(new Intent(context, DownloadService.class));
        call.resolve();
    }
}
`;

const settingsPlugin = `package ${pkg};

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/* Opens the phone's own settings for NexusHD, so a blocked permission can be turned back on. */
@CapacitorPlugin(name = "AppSettings")
public class AppSettingsPlugin extends Plugin {
    private void launch(PluginCall call, Intent intent) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the settings");
        }
    }

    private Intent detailsIntent() {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        return intent;
    }

    @PluginMethod
    public void openNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 26) {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            launch(call, intent);
        } else {
            launch(call, detailsIntent());
        }
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        launch(call, detailsIntent());
    }
}
`;

const galleryPlugin = `package ${pkg};

import android.Manifest;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.ContentResolver;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/* The phone's gallery: lists its videos (with a picture for each) and saves films into
   Movies/NexusHD. Saving needs no permission on Android 10 and newer; listing does. */
@CapacitorPlugin(
    name = "Gallery",
    permissions = {
        @Permission(alias = "videos", strings = { Manifest.permission.READ_MEDIA_VIDEO }),
        @Permission(alias = "storage", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class GalleryPlugin extends Plugin {
    private final Map<String, OutputStream> streams = new HashMap<>();
    private final Map<String, Uri> targets = new HashMap<>();

    private String alias() {
        return Build.VERSION.SDK_INT >= 33 ? "videos" : "storage";
    }

    private boolean granted() {
        return getPermissionState(alias()) == PermissionState.GRANTED;
    }

    private JSObject accessResult() {
        JSObject result = new JSObject();
        result.put("granted", granted());
        return result;
    }

    @PluginMethod
    public void hasAccess(PluginCall call) {
        call.resolve(accessResult());
    }

    @PluginMethod
    public void requestAccess(PluginCall call) {
        if (granted()) {
            call.resolve(accessResult());
        } else {
            requestPermissionForAlias(alias(), call, "accessCallback");
        }
    }

    @PermissionCallback
    private void accessCallback(PluginCall call) {
        call.resolve(accessResult());
    }

    private static String text(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        return index < 0 || cursor.isNull(index) ? "" : cursor.getString(index);
    }

    private static long number(Cursor cursor, String column) {
        int index = cursor.getColumnIndex(column);
        return index < 0 || cursor.isNull(index) ? 0L : cursor.getLong(index);
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (!granted()) {
            call.reject("No access to the gallery");
            return;
        }
        int limit = call.getInt("limit", 600);
        JSArray items = new JSArray();
        String[] columns = new String[] {
            MediaStore.Video.Media._ID,
            MediaStore.Video.Media.DISPLAY_NAME,
            MediaStore.Video.Media.DURATION,
            MediaStore.Video.Media.SIZE,
            MediaStore.Video.Media.DATE_ADDED,
            MediaStore.Video.Media.WIDTH,
            MediaStore.Video.Media.HEIGHT,
            MediaStore.Video.Media.BUCKET_DISPLAY_NAME
        };
        Cursor cursor = null;
        try {
            cursor = getContext().getContentResolver().query(
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                columns,
                null,
                null,
                MediaStore.Video.Media.DATE_ADDED + " DESC"
            );
            while (cursor != null && cursor.moveToNext() && items.length() < limit) {
                long id = number(cursor, MediaStore.Video.Media._ID);
                Uri uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id);
                JSObject item = new JSObject();
                item.put("id", id);
                item.put("uri", uri.toString());
                item.put("name", text(cursor, MediaStore.Video.Media.DISPLAY_NAME));
                item.put("duration", number(cursor, MediaStore.Video.Media.DURATION));
                item.put("size", number(cursor, MediaStore.Video.Media.SIZE));
                item.put("added", number(cursor, MediaStore.Video.Media.DATE_ADDED));
                item.put("width", number(cursor, MediaStore.Video.Media.WIDTH));
                item.put("height", number(cursor, MediaStore.Video.Media.HEIGHT));
                item.put("folder", text(cursor, MediaStore.Video.Media.BUCKET_DISPLAY_NAME));
                items.put(item);
            }
        } catch (Exception e) {
            call.reject("Could not read the gallery");
            return;
        } finally {
            if (cursor != null) cursor.close();
        }
        JSObject result = new JSObject();
        result.put("items", items);
        call.resolve(result);
    }

    @PluginMethod
    public void thumbnail(PluginCall call) {
        Long id = call.getLong("id");
        if (id == null) {
            call.reject("No video");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        Bitmap bitmap = null;
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                Uri uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id);
                bitmap = resolver.loadThumbnail(uri, new Size(360, 220), null);
            } else {
                bitmap = MediaStore.Video.Thumbnails.getThumbnail(
                    resolver, id, MediaStore.Video.Thumbnails.MINI_KIND, null);
            }
        } catch (Exception e) {
            bitmap = null;
        }
        if (bitmap == null) {
            call.reject("No picture");
            return;
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.JPEG, 72, out);
        JSObject result = new JSObject();
        result.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
        call.resolve(result);
    }

    @PluginMethod
    public void saveBegin(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("Saving to the gallery needs Android 10 or newer");
            return;
        }
        String name = call.getString("name", "NexusHD video.mp4");
        String mime = call.getString("mime", "video/mp4");
        try {
            ContentResolver resolver = getContext().getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Video.Media.MIME_TYPE, mime);
            values.put(MediaStore.Video.Media.RELATIVE_PATH, "Movies/NexusHD");
            values.put(MediaStore.Video.Media.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
            if (uri == null) {
                call.reject("Could not create the file");
                return;
            }
            OutputStream out = resolver.openOutputStream(uri);
            if (out == null) {
                resolver.delete(uri, null, null);
                call.reject("Could not open the file");
                return;
            }
            String id = UUID.randomUUID().toString();
            streams.put(id, out);
            targets.put(id, uri);
            JSObject result = new JSObject();
            result.put("id", id);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not create the file");
        }
    }

    @PluginMethod
    public void saveAppend(PluginCall call) {
        OutputStream out = streams.get(call.getString("id", ""));
        String data = call.getString("data", "");
        if (out == null || data == null) {
            call.reject("Nothing to write to");
            return;
        }
        try {
            out.write(Base64.decode(data, Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not write the file. The phone may be out of space.");
        }
    }

    @PluginMethod
    public void saveFinish(PluginCall call) {
        String id = call.getString("id", "");
        OutputStream out = streams.remove(id);
        Uri uri = targets.remove(id);
        if (out == null || uri == null) {
            call.reject("Nothing to finish");
            return;
        }
        try {
            out.flush();
            out.close();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Video.Media.IS_PENDING, 0);
            getContext().getContentResolver().update(uri, values, null, null);
            JSObject result = new JSObject();
            result.put("uri", uri.toString());
            call.resolve(result);
        } catch (Exception e) {
            try {
                getContext().getContentResolver().delete(uri, null, null);
            } catch (Exception ignored) {
            }
            call.reject("Could not finish saving");
        }
    }

    @PluginMethod
    public void saveAbort(PluginCall call) {
        String id = call.getString("id", "");
        OutputStream out = streams.remove(id);
        Uri uri = targets.remove(id);
        try {
            if (out != null) out.close();
        } catch (Exception ignored) {
        }
        try {
            if (uri != null) getContext().getContentResolver().delete(uri, null, null);
        } catch (Exception ignored) {
        }
        call.resolve();
    }
}
`;

const activity = `package ${pkg};

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PipPlugin.class);
        registerPlugin(DownloadServicePlugin.class);
        registerPlugin(AppSettingsPlugin.class);
        registerPlugin(GalleryPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (PipPlugin.armed) PipPlugin.enterNow(this);
    }

    // While films download, the page keeps running when the app is not on screen
    @Override
    public void onPause() {
        super.onPause();
        keepPageRunning();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepPageRunning();
    }

    private void keepPageRunning() {
        if (!DownloadService.running || getBridge() == null || getBridge().getWebView() == null) return;
        final WebView web = getBridge().getWebView();
        web.post(new Runnable() {
            @Override
            public void run() {
                try {
                    web.resumeTimers();
                    web.onResume();
                    web.dispatchWindowVisibilityChanged(View.VISIBLE);
                } catch (Exception ignored) {
                }
            }
        });
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('nexushd:pip',{detail:" + isInPictureInPictureMode + "}))",
                null
            );
        }
    }
}
`;

fs.writeFileSync(path.join(path.dirname(mainActivity), 'PipPlugin.java'), plugin);
fs.writeFileSync(path.join(path.dirname(mainActivity), 'DownloadService.java'), service);
fs.writeFileSync(path.join(path.dirname(mainActivity), 'DownloadServicePlugin.java'), servicePlugin);
fs.writeFileSync(path.join(path.dirname(mainActivity), 'AppSettingsPlugin.java'), settingsPlugin);
fs.writeFileSync(path.join(path.dirname(mainActivity), 'GalleryPlugin.java'), galleryPlugin);
fs.writeFileSync(mainActivity, activity);
console.log('Wrote PipPlugin, DownloadService, DownloadServicePlugin, AppSettingsPlugin, GalleryPlugin and MainActivity in package', pkg);

// the manifest: allow the small window, start in portrait
const manifestFile = path.join(root, 'AndroidManifest.xml');
let xml = fs.readFileSync(manifestFile, 'utf8');
xml = xml.replace(/<activity\b[^>]*>/, (tag) => {
  let next = tag;
  const add = (name, value) => {
    if (!next.includes(`android:${name}=`)) next = next.replace('<activity', `<activity android:${name}="${value}"`);
  };
  add('supportsPictureInPicture', 'true');
  add('screenOrientation', 'portrait');
  // the activity must handle these changes itself, or the window restarts in picture-in-picture
  const needed = ['orientation', 'screenSize', 'smallestScreenSize', 'screenLayout'];
  const match = /android:configChanges="([^"]*)"/.exec(next);
  if (match) {
    const have = match[1].split('|');
    const all = [...new Set([...have, ...needed])];
    next = next.replace(match[0], `android:configChanges="${all.join('|')}"`);
  } else {
    next = next.replace('<activity', `<activity android:configChanges="${needed.join('|')}"`);
  }
  return next;
});

// background downloads: the permissions and the service
for (const p of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC', 'WAKE_LOCK', 'ACCESS_WIFI_STATE']) {
  if (!xml.includes(`android.permission.${p}"`)) {
    xml = xml.replace('</manifest>', `    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
  }
}
// gallery: listing the phone's videos asks for permission (the newer Android 13 video permission,
// or the older storage permission up to Android 12); saving to Movies needs none
if (!xml.includes('android.permission.READ_MEDIA_VIDEO')) {
  xml = xml.replace('</manifest>', '    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />\n</manifest>');
}
if (!xml.includes('android.permission.READ_EXTERNAL_STORAGE')) {
  xml = xml.replace(
    '</manifest>',
    '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />\n</manifest>'
  );
}
if (!xml.includes('.DownloadService')) {
  xml = xml.replace(
    '</application>',
    `    <service
            android:name=".DownloadService"
            android:exported="false"
            android:foregroundServiceType="dataSync" />
    </application>`
  );
  console.log('Added the download service');
}

// push notifications: the Firebase file you download from the Firebase console
// (it sits in the repository folder) and the default icon and channel
const firebaseFile = 'google-services.json';
if (fs.existsSync(firebaseFile)) {
  let firebase = null;
  try {
    firebase = JSON.parse(fs.readFileSync(firebaseFile, 'utf8'));
  } catch {
    console.error('google-services.json is not valid. Download it again from the Firebase console.');
    process.exit(1);
  }
  const names = (firebase.client || []).map((c) => c.client_info?.android_client_info?.package_name);
  if (!names.includes(pkg)) {
    console.error(
      `google-services.json has no Android app called ${pkg} (it has: ${names.join(', ') || 'none'}). ` +
        'In the Firebase console add an Android app with that name, then download the file again.'
    );
    process.exit(1);
  }
  fs.copyFileSync(firebaseFile, 'android/app/google-services.json');
  console.log('Added google-services.json for push notifications');
} else {
  console.log('google-services.json is not in the repository, so this build has no push notifications');
}
if (!xml.includes('default_notification_channel_id')) {
  xml = xml.replace(
    '</application>',
    `    <meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="nexushd_updates" />
        <meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@drawable/ic_stat_nexus" />
    </application>`
  );
}

// shared links: nexushd://movie/123 opens that title in the app
if (!xml.includes('android:scheme="nexushd"')) {
  const filter = `
        <intent-filter>
            <action android:name="android.intent.action.VIEW" />
            <category android:name="android.intent.category.DEFAULT" />
            <category android:name="android.intent.category.BROWSABLE" />
            <data android:scheme="nexushd" />
        </intent-filter>
    `;
  xml = xml.replace(/<\/activity>/, `${filter}</activity>`);
  console.log('Added the nexushd:// link filter');
}
fs.writeFileSync(manifestFile, xml);
console.log(/<activity\b[^>]*>/.exec(xml)?.[0]);
