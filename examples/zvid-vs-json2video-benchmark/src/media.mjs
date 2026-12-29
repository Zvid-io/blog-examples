import { spawnSync } from 'node:child_process'
import { durations, stats } from './study.mjs'

function run(command, args) {
  const result = spawnSync(command, ['-v', 'error', ...args], {
    maxBuffer: 16 * 1024 * 1024,
    timeout: 180000,
  })
  if (result.status !== 0 || result.stderr.length)
    throw Error(command + ' failed. Check the installation and input MP4.')
  return result.stdout
}
export function audioClicks(buffer, startMs) {
  const samples = buffer.length / 4,
    times = []
  for (const expected of [1000, 5000, 9000]) {
    let onset = null
    for (
      let n = Math.max(0, Math.floor((expected - startMs - 300) * 48));
      n < samples && n < (expected - startMs + 300) * 48;
      n++
    ) {
      if (Math.abs(buffer.readFloatLE(n * 4)) >= 0.2) {
        onset = startMs + n / 48
        break
      }
    }
    times.push(onset)
  }
  return times
}
export function correlateClicks(buffer, startMs) {
  // Match the 10 ms, 1480 Hz tone. Locate the gated burst before fitting its onset.
  return audioClicks(buffer, startMs).map((coarse) => {
    if (coarse == null) return null
    const first = Math.round((coarse - startMs) * 48)
    let best = -1,
      onset
    for (let i = first - 80; i <= first + 80; i++) {
      if (i < 0 || i + 480 >= buffer.length / 4) continue
      let dot = 0,
        power = 0,
        ref = 0
      for (let j = -80; j < 560; j++) {
        const expected = j >= 0 && j <= 480 ? Math.sin((2 * Math.PI * 1480 * j) / 48000) : 0
        const sample = i + j < 0 || 4 * (i + j) >= buffer.length ? 0 : buffer.readFloatLE((i + j) * 4)
        dot += expected * sample
        power += sample * sample
        ref += expected * expected
      }
      const score = dot / Math.sqrt(power * ref)
      if (score > best) {
        best = score
        onset = i
      }
    }
    return best > 0.8 ? startMs + onset / 48 : null
  })
}
export function markerAnalysis(times, centers, edges, clicks) {
  const flashes = []
  for (let i = 0; i < times.length; i++) {
    if (centers[i] <= 190) continue
    if (i === 0 || centers[i - 1] <= 190) flashes.push({ frame: i, ms: times[i], frames: 0 })
    flashes.at(-1).frames++
  }
  const markers = [25, 125, 225].map((target, i) => {
    const flash = flashes.find((f) => Math.abs(f.ms - 40 * target) < 300)
    const audioMs = clicks[i]
    return {
      target,
      audioMs,
      ...flash,
      frameError: flash ? flash.frame - target : null,
      audioMinusVideoMs: flash && Number.isFinite(audioMs) ? audioMs - flash.ms : null,
    }
  })
  const motion = edges.slice(75, 176)
  const steps = motion.slice(1).map((x, i) => motion[i] - x)
  const positions = motion.map((x, i) => Math.abs(1920 - 19.2 * i - x))
  const offsets = markers.map((m) => m.audioMinusVideoMs)
  return {
    markers,
    driftMs: offsets.every(Number.isFinite) ? offsets.at(-1) - offsets[0] : null,
    flashCount: flashes.length,
    edgeX: motion,
    stepPixels: stats(steps),
    staticSteps: steps.filter((d) => d === 0).length,
    backwardSteps: steps.filter((d) => d < 0).length,
    maxPositionErrorPx: Math.max(...positions),
    maxSyncErrorMs: offsets.every(Number.isFinite) ? Math.max(...offsets.map(Math.abs)) : null,
  }
}
export function analyze(file, name) {
  const probe = (...args) => JSON.parse(run('ffprobe', [...args, '-of', 'json', file]))
  const { streams, format } = probe('-show_streams', '-show_format')
  const video = streams.find((s) => s.codec_type === 'video'),
    audio = streams.find((s) => s.codec_type === 'audio')
  const { frames } = probe(
    '-select_streams',
    'v:0',
    '-show_frames',
    '-show_entries',
    'frame=best_effort_timestamp_time',
  )
  const times = frames.map((f) => 1000 * Number(f.best_effort_timestamp_time))
  if (!times.length || !times.every(Number.isFinite) || !Object.hasOwn(durations, name))
    throw Error('Missing frame data')
  const gaps = times.slice(1).map((v, i) => v - times[i])
  const result = {
    width: video.width,
    height: video.height,
    fps: video.avg_frame_rate,
    codec: video.codec_name,
    videoBitrate: Number(video.bit_rate) || null,
    pixelFormat: video.pix_fmt,
    colorSpace: video.color_space ?? null,
    audioRate: Number(audio?.sample_rate) || null,
    audioSeconds: Number(audio?.duration) || null,
    audio: audio?.codec_name ?? null,
    durationMs: Number(format.duration) * 1000,
    frames: times.length,
    frameDelta: times.length - durations[name] * 25,
    firstFrameMs: times[0],
    lastFrameMs: times.at(-1),
    minGapMs: Math.min(...gaps),
    maxGapMs: Math.max(...gaps),
    irregularGaps: gaps.filter((g) => Math.abs(g - 40) > 0.1).length,
  }
  result.mib = Number(format.size) / 1048576
  result.averageMbps = (Number(format.size) * 8) / (Number(format.duration) * 1e6)
  result.durationErrorMs = result.durationMs - durations[name] * 1000
  if (name !== 'precision') {
    const image = run('ffmpeg', [
      '-i',
      file,
      '-an',
      '-vf',
      'scale=96:54,format=gray',
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-',
    ])
    const area = 96 * 54,
      levels = [],
      delta = []
    for (let i = 0; i < image.length; i += area) {
      let light = 0,
        change = 0
      for (let j = i; j < i + area; j++) {
        light += image[j]
        if (i) change += Math.abs(image[j] - image[j - area])
      }
      levels.push(light / area)
      delta.push(change / area)
    }
    const targets =
      name === 'montage'
        ? [250, 500]
        : Array.from({ length: durations[name] / 5 - 1 }, (_, i) => 125 * (i + 1))
    result.cuts = targets.map((frame) => {
      const window = delta.slice(frame - 4, frame + (name === 'montage' ? 15 : 5))
      const strongest = window.indexOf(Math.max(...window)) + frame - 4
      return { frame, strongest, offset: strongest - frame, change: window }
    })
    if (name === 'product') {
      // A patch of the uninterrupted right margin changes with each card.
      const patch = run('ffmpeg', [
        '-i',
        file,
        '-an',
        '-vf',
        'crop=20:20:1030:1300,scale=1:1,format=rgb24',
        '-fps_mode',
        'passthrough',
        '-f',
        'rawvideo',
        '-',
      ])
      result.cardChanges = targets.map((frame) => {
        const changes = []
        for (let n = frame - 5; n <= frame + 5; n++) {
          changes.push(
            [0, 1, 2].reduce((total, k) => total + Math.abs(patch[n * 3 + k] - patch[(n - 1) * 3 + k]), 0),
          )
        }
        const peak = Math.max(...changes)
        return { frame, peak, offset: peak > 15 ? changes.indexOf(peak) - 5 : null }
      })
    }
    result.darkFrames = levels.flatMap((v, i) => (v < 3 ? [i] : []))
    if (audio) {
      const sound = run('ffmpeg', ['-i', file, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'])
      result.silentFrames = []
      for (let i = 0; i < times.length; i++) {
        const start = Math.round((times[i] - Number(audio.start_time ?? 0) * 1000) * 16)
        let peak = 0
        for (let j = Math.max(start, 0); j < start + 640 && j * 2 < sound.length; j++)
          peak = Math.max(peak, Math.abs(sound.readInt16LE(2 * j)))
        if (peak < 3) result.silentFrames.push(i)
      }
    }
    return result
  }
  if (video.width !== 1920 || video.height !== 1080 || !audio) throw Error('Unexpected calibration format')
  function gray(crop) {
    return run('ffmpeg', [
      '-i',
      file,
      '-an',
      '-vf',
      'crop=' + crop + ',format=gray',
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-',
    ])
  }
  const center = gray('8:8:956:536'),
    strip = gray('1920:2:0:300')
  if (center.length !== 64 * times.length || strip.length !== 3840 * times.length)
    throw Error('Decoded frame mismatch')
  const levels = times.map(
    (_, i) => center.subarray(i * 64, (i + 1) * 64).reduce((sum, x) => sum + x, 0) / 64,
  )
  const edges = times.map((_, i) =>
    strip.subarray(i * 3840, i * 3840 + 1920).reduce((sum, x) => sum + Number(x < 85), 0),
  )
  const audioData = run('ffmpeg', ['-i', file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'])
  return {
    ...result,
    ...markerAnalysis(times, levels, edges, correlateClicks(audioData, 1000 * Number(audio.start_time ?? 0))),
  }
}
