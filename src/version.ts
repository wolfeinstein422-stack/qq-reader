// The app's version, from package.json (filled in when the app is built).
declare const __APP_VERSION__: string;

/** As on the Releases page: "0.9" for 0.9.0. */
export const APP_VERSION = __APP_VERSION__.replace(/\.0$/, '');
