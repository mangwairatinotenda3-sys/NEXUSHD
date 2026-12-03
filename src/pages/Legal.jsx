import { useEffect } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Header from '../components/Header.jsx';
import { FEEDBACK_EMAIL } from '../services/feedback.js';
import '../styles/legal.css';

const UPDATED = '2 December 2026';
function Privacy() {
  return (
    <>
      <p className="legal-short">
        <b>In short:</b> NexusHD has no ads, no tracking and no analytics, and we never sell your
        information. We only keep what the app needs to work, and you can delete your account at
        any time.
      </p>

      <h2>1. What the app keeps</h2>
      <p>
        <b>If you sign in with Google:</b> the name, email address and profile photo of your Google
        account, which we use to create your NexusHD profile. We never receive your Google
        password. You can then choose a display name, a @username and a short bio, and change your
        profile picture. Your display name, @username, bio and picture are your public profile.
      </p>
      <p>
        <b>Your list:</b> the titles you save are stored with your account so they follow you to
        other devices. If you do not sign in, your list stays on your phone only.
      </p>
      <p>
        <b>Notifications (Android app):</b> if you switch Notifications on, a random address for
        your phone is stored with the app version and, if you are signed
        in, your account id. It is only used to send you the movie notifications you chose. Turn
        Notifications off in Settings and it is deleted.
      </p>
      <p>
        <b>Only on your phone:</b> your theme and notification choice, recent searches, recently
        viewed titles, where you stopped watching, and the films you download. This never leaves
        your device.
      </p>
      <p>
        <b>Videos on your phone (Android app):</b> only if you open "Videos on this phone" and
        allow it, NexusHD can see the videos in your gallery so it can list and play them. They are
        never uploaded or shared. When you choose "Save to gallery" on a downloaded film, the film
        is saved to the Movies folder of your phone.
      </p>
      <p>
        We do not collect your contacts, your location or your phone's advertising ID, and the app
        contains no advertising or analytics code.
      </p>

      <h2>2. Other services</h2>
      <p>
        To work, the app uses a few outside services: one for movie and series information, one
        for trailers, one for the free public domain films, one for notifications and one for the
        app's text font. They can see your internet address when the app asks them for something,
        and each follows its own privacy policy. Signing in with Google is handled by Google, and
        you can stop NexusHD using your Google details at any time by deleting your account.
      </p>

      <h2>3. Notifications</h2>
      <p>
        Some alerts, such as a finished download or a Coming soon reminder, are created by the app
        on your phone. Movie notifications (a trending film, a film in your My List coming out
        today, and a weekly Coming soon pick) are sent from our server and contain no personal
        information. You can turn all notifications, or each kind, off in Settings.
      </p>

      <h2>4. Keeping and deleting your information</h2>
      <p>
        Your account information stays until you delete your account. You can delete it yourself
        from the Profile screen, which removes your account and your saved list. Information on
        your phone is removed when you clear the app's data or uninstall it. In Settings you can
        also clear your search history and recently viewed titles.
      </p>

      <h2>5. Children</h2>
      <p>
        NexusHD is not meant for children under 13, and we do not knowingly collect their
        information. If you think a child has made an account, contact us and we will remove it.
      </p>

      <h2>6. Security</h2>
      <p>
        Connections are encrypted (HTTPS). No service is perfectly secure, so please keep your
        Google account secure and turn on 2-step verification.
      </p>

      <h2>7. Changes</h2>
      <p>
        If this policy changes, the date at the top changes and we will mention important changes
        in the release notes.
      </p>

      <h2>8. Contact</h2>
      <p>
        Questions or requests about your information: email{' '}
        <a href={`mailto:${FEEDBACK_EMAIL}`}>{FEEDBACK_EMAIL}</a>.
      </p>
    </>
  );
}

function Terms() {
  return (
    <>
      <p className="legal-short">
        <b>In short:</b> NexusHD helps you find what to watch and plays free, public domain films.
        Use it lawfully, and check that a film is free to watch where you live.
      </p>

      <h2>1. What NexusHD is</h2>
      <p>
        NexusHD is a discovery app for movies and series. Titles, pictures, ratings and trailers
        come from other services. NexusHD does not host videos itself and does not offer paid or
        pirated films.
      </p>

      <h2>2. Using the app</h2>
      <ul>
        <li>You must be at least 13 years old.</li>
        <li>Use the app lawfully and do not try to disrupt it, attack it or misuse other people's accounts.</li>
        <li>Keep your Google account secure. You are responsible for what happens under your NexusHD account.</li>
        <li>Pick a username that is not offensive and does not pretend to be someone else.</li>
      </ul>

      <h2>3. Free Films and copyright</h2>
      <p>
        Free Films come from public archives and are tagged by their uploaders as public domain or
        openly licensed. Copyright rules are different in every country, so a film that is free in
        one country may not be free in another. It is your responsibility to make sure a film is free
        to watch where you live.
      </p>
      <p>
        Downloads are for your own offline viewing. Do not copy, sell or share the films in a way the
        film's licence does not allow.
      </p>

      <h2>4. Other people's content</h2>
      <p>
        Trailers, posters, descriptions and names belong to their owners. Watching a trailer does not
        give you any right to the full film.
      </p>

      <h2>5. Your account</h2>
      <p>
        You can delete your account at any time from the Profile screen. We may suspend an account
        that is used to abuse the app or other people.
      </p>

      <h2>6. No promises, and limits</h2>
      <p>
        NexusHD is provided "as is". It may change, have bugs or stop working, and the services it
        depends on may be unavailable. To the extent the law allows, NexusHD and its maker are not
        responsible for losses that come from using the app. Rights you have by law that cannot be
        removed still apply.
      </p>

      <h2>7. Rights holders</h2>
      <p>
        If you own the rights to a film and believe it should not be listed in the app, please{' '}
        email <a href={`mailto:${FEEDBACK_EMAIL}`}>{FEEDBACK_EMAIL}</a> with a link to the film, and we will
        remove it from the app promptly.
      </p>

      <h2>8. Changes</h2>
      <p>
        We may update these terms. The date at the top shows the latest version, and using the app
        after a change means you accept it.
      </p>

      <h2>9. Contact</h2>
      <p>
        Email <a href={`mailto:${FEEDBACK_EMAIL}`}>{FEEDBACK_EMAIL}</a>.
      </p>
    </>
  );
}

const DOCS = {
  privacy: { label: 'Privacy', title: 'Privacy Policy', Body: Privacy },
  terms: { label: 'Terms', title: 'Terms of Use', Body: Terms },
};

export default function Legal() {
  const { doc } = useParams();
  const navigate = useNavigate();
  const page = DOCS[doc];

  // a reading page: no bottom tab bar
  useEffect(() => {
    document.body.classList.add('hide-nav');
    return () => document.body.classList.remove('hide-nav');
  }, []);

  if (!page) return <Navigate to="/settings" replace />;
  const { title, Body } = page;

  return (
    <div className="page">
      <Header title={title} back />

      <div className="legal-tabs">
        <div className="segmented" role="tablist" aria-label="Legal documents">
          {Object.entries(DOCS).map(([id, d]) => (
            <button
              key={id}
              role="tab"
              aria-selected={doc === id}
              className={doc === id ? 'on' : ''}
              onClick={() => navigate(`/legal/${id}`, { replace: true })}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <article className="legal">
        <div className="legal-date">Last updated {UPDATED}</div>
        <Body />
      </article>
    </div>
  );
                                 }
