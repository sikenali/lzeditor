import assert from 'node:assert/strict'
import { deviceWidthFor, DEVICE_LOGICAL_WIDTH, DEFAULT_FIT_SCALE, DevicePlatform } from '../src/utils/devicePreview.ts'
assert.equal(deviceWidthFor('iphone', 0.73), 274)            // Math.round(375*0.73)
assert.equal(deviceWidthFor('ipad', 0.73), 561)              // Math.round(768*0.73)
assert.equal(deviceWidthFor('iphone', 1), 375)
assert.equal(DEVICE_LOGICAL_WIDTH.iphone, 375)
assert.equal(DEFAULT_FIT_SCALE, 0.73)
