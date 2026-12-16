# Media sources

Imagery policy: every photo and video on the site shows a man, and each
exercise photo shows the exact movement it illustrates. The background
video is decorative stock footage; the webcam is never used as decoration.

All media is from Pexels and used under the Pexels License
(https://www.pexels.com/license/): free to use, attribution not required,
modification allowed. Files were downloaded from the Pexels CDN at web size
and are stored in the repo, so the app makes no third-party media requests.
Creator names were checked on each Pexels page on 2026-12-16.

## Photos (this folder)

| File | Used for | Pexels page | Creator |
| --- | --- | --- | --- |
| hero-squat.jpg | Not used: removed from the hero, kept in `../unused/` | https://www.pexels.com/photo/a-man-working-out-20240046/ | Giovanni Caprio |
| exercise-squat.jpg | Squat card (barbell, squat rack) | https://www.pexels.com/photo/a-man-doing-squats-5327530/ | Tima Miroshnichenko |
| exercise-pushup.jpg | Push-up card | https://www.pexels.com/photo/man-doing-a-push-up-in-a-gym-15144758/ | Krzysztof Biernat |
| exercise-curl.jpg | Bicep curl card (dumbbell) | https://www.pexels.com/photo/photo-of-male-gymnast-doing-dumbbell-bicep-curls-3763115/ | Andrea Piacquadio |

The push-up photo shows push-ups on hex dumbbells used as handles, on
rubber gym matting. No freely licensed photo of a man using dedicated
push-up bars on an exercise mat was found. If one turns up, replace
`exercise-pushup.jpg` and update this row.

## Video (`../video`)

| File | Used for | Pexels page | Creator |
| --- | --- | --- | --- |
| hero-workouts-540p.mp4 | Ambient page background (montage, see below) | see below | see below |
| hero-workouts-poster.jpg | Poster and fallback (a frame of the montage's squat section) | as above | Tima Miroshnichenko |

The montage is about 22 s, 960x540, 25 fps, no audio (about 2.4 MB). It joins
three 8-second excerpts with 0.8 s crossfades, in this order:

| Section | Pexels page | Creator | Excerpt |
| --- | --- | --- | --- |
| Squat (barbell, Smith machine) | https://www.pexels.com/video/man-doing-barbell-squats-5319755/ | Tima Miroshnichenko | 0:02-0:10 |
| Push-up | https://www.pexels.com/video/a-man-doing-push-ups-4367576/ | Pavel Danilyuk | 0:04-0:12 |
| Bicep curl (barbell) | https://www.pexels.com/video/4367577/ | Pavel Danilyuk | 0:01-0:09 |

The squat and push-up excerpts were brightened (gamma lift), because the
originals are shot in dark gyms. The page shows the clip with only a light
blur, so it is kept at 960x540 rather than downscaled further.

# Font

`../fonts/dm-sans-latin-variable.woff2` is DM Sans (variable weight, Latin
subset), from https://github.com/googlefonts/dm-fonts, licensed under the
SIL Open Font License 1.1 (see `../fonts/OFL.txt`).
