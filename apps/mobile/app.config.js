// Extends app.json with values that differ per build.
// EXPO_BASE_URL: path prefix when the web app is hosted in a sub-folder (GitHub Pages: /kredit/app).
// EXPO_PUBLIC_API_URL: the live API; without it the app runs in clearly labelled demo mode.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL ?? '' },
});
