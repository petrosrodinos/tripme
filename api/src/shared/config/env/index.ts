import { parseCorsUrls } from '../cors';

// Raw values; validated and defaulted by env.validation.ts at startup.
export default () => ({
    ...process.env,
    CORS_URLS: parseCorsUrls(process.env.CORS_URLS),
});
