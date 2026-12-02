// Quiet effects generated on the device: no audio downloads or background music.
export function createGameAudio(scope = globalThis) {
  let context;
  let master;
  let enabled = false;
  let lastFlap = -1;
  const preferences = scope.childpagePreferences;
  if (preferences?.get().sound) {
    const activate = () => { if (preferences.get().sound) audio.setEnabled(true); };
    scope.document?.addEventListener('pointerdown', activate, { once: true });
    scope.document?.addEventListener('keydown', activate, { once: true });
  }
  const audio = {
    async setEnabled(value) {
      if (!value) {
        enabled = false;
        preferences?.set('sound', false);
        if (master) {
          master.gain.cancelScheduledValues(context.currentTime);
          master.gain.setTargetAtTime(0, context.currentTime, .01);
        }
        return false;
      }
      const Audio = scope.AudioContext || scope.webkitAudioContext;
      if (!Audio) return false;
      try {
        if (!context) {
          context = new Audio();
          master = context.createGain();
          master.gain.value = 0;
          master.connect(context.destination);
        }
        await context.resume();
        enabled = context.state === 'running';
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setTargetAtTime(enabled ? .055 : 0, context.currentTime, .01);
      } catch { enabled = false; }
      if (enabled) preferences?.set('sound', true);
      return enabled;
    },
    play(effect) {
      if (!enabled || !preferences?.get().sound || context.state !== 'running') return;
      const now = context.currentTime;
      if (effect === 'flap') {
        if (now - lastFlap < .06) return;
        lastFlap = now;
      }
      const notes = effect === 'star' ? [[880, 1175, 0, .09], [1175, 1320, .08, .12]]
        : effect === 'pop' ? [[620, 220, 0, .095]]
        : effect === 'finish' ? [[523, 523, 0, .22]] : [[440, 660, 0, .075]];
      for (const [from, to, delay, length] of notes) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const at = now + delay;
        oscillator.type = 'triangle';
        oscillator.frequency.setValueAtTime(from, at);
        oscillator.frequency.linearRampToValueAtTime(to, at + length);
        envelope.gain.setValueAtTime(0, at);
        envelope.gain.linearRampToValueAtTime(.65, at + .009);
        envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
        oscillator.connect(envelope); envelope.connect(master);
        oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
        oscillator.start(at); oscillator.stop(at + length + .015);
      }
    },
  };
  return audio;
}
