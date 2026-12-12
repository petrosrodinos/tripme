/**
 * Jest-only CommonJS stand-in for @nestjs/common/utils/load-package.util.js, whose
 * `import.meta.url` cannot be compiled to CommonJS. Same behaviour, using `require`.
 */
const cache = new Map();

function loadPackageSync(packageName, context, loaderFn) {
    if (cache.has(packageName)) return cache.get(packageName);
    const pkg = loaderFn ? loaderFn() : require(packageName);
    cache.set(packageName, pkg);
    return pkg;
}

async function loadPackage(packageName, context, loaderFn) {
    if (cache.has(packageName)) return cache.get(packageName);
    const pkg = loaderFn ? await loaderFn() : require(packageName);
    cache.set(packageName, pkg);
    return pkg;
}

function loadPackageCached(packageName, context) {
    return cache.has(packageName) ? cache.get(packageName) : loadPackageSync(packageName, context);
}

async function tryLoadPackage(packageName, loaderFn) {
    try {
        return await loadPackage(packageName, undefined, loaderFn);
    } catch {
        return null;
    }
}

module.exports = { loadPackage, loadPackageSync, loadPackageCached, tryLoadPackage };
