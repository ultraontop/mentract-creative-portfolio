# M-ORBIT sound clips

Put MP3 files here with exactly these names (lower case). Any that are missing are replaced by a synthesized cue
(js/modules/sound.js), so you can add them one at a time.

| File        | Plays when                                              | Suggested length |
|-------------|---------------------------------------------------------|------------------|
| normal.mp3  | Normal pill; calming down after Angry                   | 0.2–0.4 s        |
| happy.mp3   | Happy pill or reaction                                  | 0.2–0.4 s        |
| shy.mp3     | Shy pill or reaction                                    | 0.3–0.5 s        |
| angry.mp3   | Angry pill, or flinging the mascot                      | 0.5–0.8 s        |
| dock.mp3    | M-ORBIT flies into Section 06                           | 0.3–0.5 s        |
| undock.mp3  | M-ORBIT flies back to the corner                        | 0.2–0.4 s        |
| feed.mp3    | Clicking / tapping M-ORBIT                              | 0.2–0.4 s        |

## Cutting a clip

Export the effects on their own from your edit project if you can: the showcase video's soundtrack has music under
the effects, so a clip cut straight from the MP4 carries the beat with it.

    ffmpeg -ss 1.20 -t 0.40 -i M-ORBIT-sfx.wav -af "afade=t=out:st=0.32:d=0.08,loudnorm=I=-18:TP=-2" -c:a libmp3lame -q:a 4 normal.mp3

Change `-ss` (start), `-t` (length) and the fade start (length minus 0.08) for each cue.

The site plays files at 55 % volume. MP3s are revalidated on each visit, so replacing a file takes effect at once.
