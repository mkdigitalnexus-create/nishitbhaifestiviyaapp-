"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadServerPackage = loadServerPackage;
const node_module_1 = require("node:module");
const node_path_1 = __importDefault(require("node:path"));
const globalForRequire = globalThis;
function getProjectRequire() {
    if (!globalForRequire.__frameflowRequire) {
        globalForRequire.__frameflowRequire = (0, node_module_1.createRequire)(node_path_1.default.join(process.cwd(), "package.json"));
    }
    return globalForRequire.__frameflowRequire;
}
/**
 * Loads a Node.js server package at runtime relative to the project root,
 * avoiding Turbopack external symlink/junction creation on exFAT volumes.
 */
function loadServerPackage(packageName) {
    const req = getProjectRequire();
    return req(/* turbopackIgnore: true */ packageName);
}
