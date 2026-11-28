# AI Log

This log records the key interactions in building this app, including the places where the AI made mistakes and how they were caught.

> **Before submitting:** Check each entry against your own chat history and add anything you asked or changed yourself. The log must describe what your group actually did. Remove any entry you cannot explain in the viva.

## 1. Project brief and design decisions

- **Prompt (summary):** Build a visitor photo slideshow from the assignment brief. Make sure every requirement is covered: name and photos, slideshow on upload, returning visitors, privacy, file validation, size limits, and simultaneous uploads.
- **AI output:** A Flask app with SQLite, Pillow validation, and a polling display.
- **Decision:** Choose polling over WebSockets. Polling is simpler on smart TV browsers and is fast enough for a 3-second worst case. Recorded in ASSUMPTIONS A19.

## 2. Identifying returning visitors

- **Prompt (summary):** How should a returning visitor be recognised without accounts?
- **AI output:** An HttpOnly cookie with a random token. Only its SHA-256 hash is stored.
- **Check:** Confirmed that the database contains only hashes, and that a visitor cannot delete another visitor's photo (test `test_visitor_cannot_remove_someone_elses_photo`).

## 3. Privacy: stripping metadata

- **Prompt (summary):** Photos are shown publicly. Make sure no location or camera data leaks.
- **AI output:** Re-encode every upload with Pillow and do not pass the EXIF data back.
- **Check:** Ran a script that builds a JPEG with a camera-make tag. The input contains the tag and the cleaned output does not. Turned into test `test_exif_metadata_is_stripped_from_stored_photo`.

## 4. AI was wrong: rotation index replayed a photo

- **What the AI wrote:** The display script played a queued photo (a new upload) straight away, but did not update the rotation position. So the same photo played again when the normal rotation timer fired.
- **How it was noticed:** Wrote a fake-clock test harness (`tests/js/display_harness.js`) that runs the real `display.js` against a scripted server. The "rotation advances after the slide duration" check failed: the same photo showed twice (B1 to B1).
- **Fix:** When a queued photo is shown, set the rotation index to that photo's position. The harness then passed all 7 checks.

## 5. AI was wrong: photo limit was ignored in tests

- **What the AI wrote:** `MAX_CONTENT_LENGTH` was calculated once when the config class loaded. Test overrides of `MAX_UPLOAD_MB` therefore did not change the request limit.
- **How it was noticed:** Reviewing `config.py` against the test fixture before running the suite.
- **Fix:** `create_app` recalculates `MAX_CONTENT_LENGTH` after applying overrides.

## 6. AI was wrong: returning visitor's photos ordered before new uploads

- **What the AI wrote (first draft):** When a visitor uploaded again, their photos were queued in creation order. So their older photo could play before the new one.
- **How it was noticed:** Reviewed the queue logic against requirement "as soon as an upload completes, the photo plays."
- **Fix:** New photos are placed first in the queue, followed by the returning visitor's other photos.

## 7. Concurrency: simultaneous uploads

- **Prompt (summary):** What happens when several people upload at once?
- **AI output:** Limit checks run inside `BEGIN IMMEDIATE`. A failed insert deletes its file.
- **Check:** Test `test_simultaneous_uploads_cannot_exceed_the_limit` fires 8 threads at a limit of 3. Result: exactly 3 succeed, 5 get 409, and 3 files remain on disk.

## 8. Error message hard-coded a size

- **What the AI wrote:** The 413 error message said "5 MB", even though the limit is configurable.
- **How it was noticed:** Read the message while checking the config options.
- **Fix:** The message now says "Check the size limit and try again."

## 9. Live smoke test

- **Prompt (summary):** Run the app with gunicorn and check the main endpoints.
- **Result:** Pages return 200. Missing consent returns 400. A fake PNG is rejected. A valid upload appears in `/api/slideshow`. No 500 errors appear in the access log.

## 10. Design choices

- **Prompt (summary):** Give the visitor and display pages a distinct look, not a generic template.
- **AI output:** Serif headings with a sans body, one cobalt accent, hairline rules, and no all-caps labels. The display is near-black so photos stand out. Reduced motion is respected.
- **Note:** The UI UX Pro Max skill was not available in this environment. The frontend-design guidance was used instead.
