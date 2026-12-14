let Haptics = null;
try {
  Haptics = require('expo-haptics');
} catch (e) {
  Haptics = null;
}

export function triggerHaptic(style = 'light') {
  if (!Haptics?.impactAsync) return;
  const impactStyle =
    style === 'medium'
      ? Haptics.ImpactFeedbackStyle?.Medium
      : Haptics.ImpactFeedbackStyle?.Light;
  Haptics.impactAsync(impactStyle).catch(() => {});
}