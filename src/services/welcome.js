/* First-run welcome, "What's new" and invite-friends bits that are shared by
   the app shell and Settings. Everything is stored on the phone only. */

const SEEN_KEY = 'nexushd:onboarded';
const VERSION_KEY = 'nexushd:last-version';
const EVENT = 'nexushd:welcome';

export const INVITE_URL = 'https://mangwairatinotenda3-sys.github.io/NEXUSHD/get.html';
export const INVITE_TEXT =
  'I use NexusHD to find movies and series, watch trailers and free films, and download films to watch offline. Get the app:';

const read = (key) => {
  try {
    return JSON.parse(window.localStorage.getItem(key));
  } catch {
    return null;
  }
};

const write = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

export const hasOnboarded = () => read(SEEN_KEY) === true;

/* The first entry of RELEASES is always the one shown. Each entry has its own id, so the sheet
   appears once per entry and never depends on the app's version number. */
const newsId = () => RELEASES[0].version;

export const markOnboarded = () => {
  write(SEEN_KEY, true);
  write(VERSION_KEY, newsId());
};

export const lastSeenVersion = () => read(VERSION_KEY);
export const markVersionSeen = () => write(VERSION_KEY, newsId());
export const latestRelease = () => RELEASES[0];

/* Newest first. `icon` is looked up in WhatsNew.jsx. To announce something new, put a new
   entry on top with a new id. `version` is only that id and is never shown. */
export const RELEASES = [
  {
    version: 'watch-free',
    title: 'A fresh Watch Free and a tidier Profile',
    highlights: [
      {
        icon: 'film',
        title: 'A new Watch Free',
        text: 'Films in neat rows, with animated films first, real posters, and genre, length and HD tags instead of dates.',
      },
      {
        icon: 'play',
        title: 'Play and Download always in view',
        text: 'The buttons on a film page now stay above the bottom menu, so you can always reach them.',
      },
      {
        icon: 'user',
        title: 'Account tools in Settings',
        text: 'Edit profile, Profile photo and Invite friends now live in Settings. Delete account is at the bottom.',
      },
      {
        icon: 'star',
        title: 'Fresh film suggestions',
        text: 'Suggested Movies on Downloads change every time you open it, and you can tap Refresh for more.',
      },
    ],
  },
  {
    version: '1.4.4',
    title: 'Your gallery, and a proper notification icon',
    highlights: [
      {
        icon: 'download',
        title: 'Save to gallery',
        text: 'Save a downloaded film to your phone\'s Movies folder, so it also shows in your Gallery.',
      },
      {
        icon: 'play',
        title: 'Videos on this phone',
        text: 'Open the videos in your gallery and play them in NexusHD\'s own player. Find it at the top of Downloads.',
      },
      {
        icon: 'bell',
        title: 'NexusHD notification icon',
        text: 'Notifications now show the NexusHD logo instead of a play button.',
      },
      {
        icon: 'shield',
        title: 'Clear permissions',
        text: 'Settings shows what NexusHD may use. Videos are only read when you open Videos on this phone.',
      },
    ],
  },
  {
    version: '1.4.3',
    title: 'Sign in with Google, your own profile',
    highlights: [
      {
        icon: 'user',
        title: 'Sign in with Google',
        text: 'One tap and your lists, ratings and progress follow you to every phone. No passwords to remember.',
      },
      {
        icon: 'star',
        title: 'Your name and @username',
        text: 'Pick a display name, a @username and a short bio, with a live check that the username is free.',
      },
      {
        icon: 'shield',
        title: 'Account in Settings',
        text: 'Sign out and Delete account now live in Settings, together with the rest of your controls.',
      },
      {
        icon: 'bell',
        title: 'Movie notifications',
        text: 'Trending picks, release days for your My List and a weekly Coming soon pick, with posters.',
      },
    ],
  },
  {
    version: '1.4.2',
    title: 'Movie notifications, a better Profile',
    highlights: [
      {
        icon: 'bell',
        title: 'Movie notifications',
        text: 'Get a poster notification when a film is trending, when something in your My List comes out, and a weekly Coming soon pick. Choose what you want in Settings.',
      },
      {
        icon: 'user',
        title: 'A new Profile',
        text: 'Your level, shortcuts to your lists and downloads, 11 achievements to unlock and the films you watched recently.',
      },
      {
        icon: 'download',
        title: 'Downloads keep going',
        text: 'Leave the app and your films keep downloading, with progress in the notification and a count on the Downloads tab.',
      },
      {
        icon: 'rotate',
        title: 'The player follows your phone',
        text: 'It no longer forces landscape. Turn your phone and the film turns with it, and it covers the whole screen.',
      },
    ],
  },
  {
    version: '1.4.0',
    title: 'Offline browsing, player settings, your stats',
    highlights: [
      {
        icon: 'download',
        title: 'Browse without internet',
        text: 'Titles you saw before still show up offline. Tap one and we ask you to connect, then open it for you.',
      },
      {
        icon: 'play',
        title: 'Player settings',
        text: 'Choose your normal speed, skip length, and the size and colour of subtitles. You can also stop it remembering your place.',
      },
      {
        icon: 'star',
        title: 'Your stats',
        text: 'See how many films and hours you watched, your best streak and your year, on your Profile.',
      },
      {
        icon: 'users',
        title: 'Share a title',
        text: 'Send a link to any movie or series. It opens in the app, or on the web if the app is not installed.',
      },
      {
        icon: 'list',
        title: 'Buttons that stay put',
        text: 'Play, Save and Watched now stay at the bottom of a title page, so you never scroll to find them.',
      },
      {
        icon: 'gauge',
        title: 'New Downloads page',
        text: 'Downloading and Completed tabs, Pause All, Clear All and film suggestions.',
      },
    ],
  },
  {
    version: '1.3.0',
    title: 'Your lists, reminders, better search',
    highlights: [
      {
        icon: 'list',
        title: 'Your own lists',
        text: 'Make lists like “Weekend picks” and mark what you have watched. They sync to your account.',
      },
      {
        icon: 'star',
        title: 'Ratings and notes',
        text: 'Give a film stars and write a private note. Only you can see them.',
      },
      {
        icon: 'bell',
        title: 'Coming soon',
        text: 'See what is coming out and tap Remind me. We alert you on the day.',
      },
      {
        icon: 'search',
        title: 'Better search',
        text: 'Filter by genre, year and rating, and sort the results.',
      },
      {
        icon: 'gauge',
        title: 'Faster downloads',
        text: 'See speed and time left, download on Wi-Fi only, and check how much space films use.',
      },
      {
        icon: 'pip',
        title: 'Mini player',
        text: 'Leave the app while a film plays and it keeps going in a small window.',
      },
      {
        icon: 'phone',
        title: 'Made for every screen',
        text: 'The app stays upright on your phone and fits tablets and big screens too.',
      },
    ],
  },
  {
    version: '1.2.0',
    title: 'Welcome, where to watch, feedback',
    highlights: [
      {
        icon: 'tv',
        title: 'Where to watch',
        text: 'Every movie and series now shows which streaming services have it in your country.',
      },
      {
        icon: 'compass',
        title: 'Welcome tour',
        text: 'New screens that show you around. You can open them again from Settings.',
      },
      {
        icon: 'message',
        title: 'Send feedback',
        text: 'Found a bug or have an idea? Tell us from Settings, it only takes a minute.',
      },
      {
        icon: 'users',
        title: 'Invite friends',
        text: 'Share NexusHD with one tap, from Settings or the welcome tour.',
      },
      {
        icon: 'user',
        title: 'Profile photo viewer',
        text: 'Tap your picture on the Profile screen to see it full size or change it.',
      },
    ],
  },
  {
    version: '1.1.0',
    title: 'A better player, faster downloads',
    highlights: [
      {
        icon: 'play',
        title: 'New video player',
        text: 'Double-tap to jump 10 seconds, drag to seek, change speed and lock the controls.',
      },
      {
        icon: 'rotate',
        title: 'Rotate and fill the screen',
        text: 'Films open in landscape. Switch between Fit and Fill, or rotate any time.',
      },
      {
        icon: 'download',
        title: 'Downloads that keep going',
        text: 'Downloads in the Android app now resume after a bad connection and show real progress.',
      },
      {
        icon: 'film',
        title: 'Free Films page fixed',
        text: 'The Play and Download buttons stay in view, and the tab bar steps aside while you watch.',
      },
      {
        icon: 'shield',
        title: 'Privacy and terms',
        text: 'Read how NexusHD handles your information in Settings. Updates are now signed.',
      },
      {
        icon: 'users',
        title: 'Invite friends',
        text: 'Share NexusHD with one tap from Settings.',
      },
    ],
  },
];

/* Lets Settings open the welcome tour, the news sheet, the invite sheet or the feedback sheet,
   which live in the app shell. what: 'welcome' | 'news' | 'invite' | 'feedback' */
export const openWelcome = (what) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: what }));

export const onWelcomeEvent = (fn) => {
  const handler = (e) => fn(e.detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
};

/* Android Back while the tour is open steps back through the slides */
export const BACK_EVENT = 'nexushd:back';
