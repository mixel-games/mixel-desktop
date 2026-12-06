---
name: mixel-audio
description: Build and verify gesture-unlocked Web Audio or ZzFX feedback, including mute, suspend and missing-asset recovery.
---

# Hear an intentional action

Unlock sound from the player's first deliberate gesture. Route action cues through a mute-aware master gain. Provide a synthesized fallback for missing sounds and a visible equivalent for each essential audio cue.

Route effects and music through separate gain nodes, then a master gain, a gentle compressor and the output. Connect each source once. Feed ZzFX sample buffers through this graph if the project uses ZzFX. Give distinct events a distinct attack and decay, such as a short high tick for a pickup and a low falling tone for a missed target. Apply short gain ramps when stopping or muting to avoid clicks.

Create or resume the AudioContext during a trusted click, tap or key press. Check the outcome of `resume()` and the context state before playing. Use the next intended gesture to retry a suspended context; keep the same master bus. Respect saved mute and volume preferences across restart and phase changes. If an intended sound file fails to decode or fetch, synthesize a low-volume short oscillator cue through the same master bus when sound is enabled. Preserve a simultaneous visible cue for muted players and devices that cannot start audio.

From a cold browser context, capture an idle interval, press the real start control and trigger one specific event. An independent recording of the output or samples from a trusted analyser on the final bus can distinguish a real waveform from a zero-gain route. Repeat that event while muted and after unmuting; check for a doubled cue after restart. A found `AudioContext` string, a decoded buffer or a running context proves none of these output observations. Record audible output as unverified on devices where measuring or listening is unavailable.
