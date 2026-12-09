"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoredFileModel = void 0;
const mongodb_1 = require("@/lib/mongodb");
const { Schema } = mongodb_1.mongoose;
const StoredFileSchema = new Schema({
    path: {
        type: String,
        required: true,
        unique: true,
        index: true,
        trim: true,
    },
    contentType: {
        type: String,
        required: true,
        default: "application/octet-stream",
    },
    size: {
        type: Number,
        required: true,
    },
    data: {
        type: Buffer,
        required: true,
    },
}, {
    timestamps: true,
    versionKey: false,
});
exports.StoredFileModel = mongodb_1.mongoose.models.StoredFile ||
    mongodb_1.mongoose.model("StoredFile", StoredFileSchema);
