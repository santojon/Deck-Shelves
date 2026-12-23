declare const __DEV__: boolean;
/** The QA harness flags of a development build, by name; empty in production. */
declare const __QA__: Readonly<Record<string, string>>;
declare const __QA_ON__: boolean;

declare module "*.svg?raw" { const text: string; export default text; }
