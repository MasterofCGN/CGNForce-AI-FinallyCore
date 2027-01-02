function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function parseFrameRate(value) {
  if (typeof value !== "string") return null;
  const [numerator, denominator] = value.split("/").map(Number);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
  return Number((numerator / denominator).toFixed(3));
}
export function evaluateMedia(probe, policy = {}) {
  const rules = { minDurationSeconds: policy.minDurationSeconds ?? 1, maxDurationSeconds: policy.maxDurationSeconds ?? 1800, minWidth: policy.minWidth ?? 320, minHeight: policy.minHeight ?? 180, requireVideo: policy.requireVideo ?? true, requireAudio: policy.requireAudio ?? false };
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.find((stream) => stream.codec_type === "video") || null;
  const audio = streams.find((stream) => stream.codec_type === "audio") || null;
  const durationSeconds = finiteNumber(probe?.format?.duration);
  const sizeBytes = finiteNumber(probe?.format?.size);
  const width = finiteNumber(video?.width);
  const height = finiteNumber(video?.height);
  const frameRate = parseFrameRate(video?.avg_frame_rate || video?.r_frame_rate);
  const findings = [];
  if (rules.requireVideo && !video) findings.push({ severity: "error", code: "VIDEO_STREAM_MISSING", message: "ไม่พบ video stream" });
  if (rules.requireAudio && !audio) findings.push({ severity: "error", code: "AUDIO_STREAM_MISSING", message: "ไม่พบ audio stream" });
  if (durationSeconds === null) findings.push({ severity: "error", code: "DURATION_UNAVAILABLE", message: "อ่านระยะเวลาสื่อไม่ได้" });
  else {
    if (durationSeconds < rules.minDurationSeconds) findings.push({ severity: "error", code: "DURATION_TOO_SHORT", message: "ระยะเวลาสั้นกว่าค่าขั้นต่ำ" });
    if (durationSeconds > rules.maxDurationSeconds) findings.push({ severity: "error", code: "DURATION_TOO_LONG", message: "ระยะเวลาเกินค่าที่กำหนด" });
  }
  if (video && (width === null || height === null)) findings.push({ severity: "warning", code: "DIMENSIONS_UNAVAILABLE", message: "อ่านความละเอียดวิดีโอไม่ได้" });
  else if (video && (width < rules.minWidth || height < rules.minHeight)) findings.push({ severity: "error", code: "RESOLUTION_TOO_LOW", message: "ความละเอียดต่ำกว่าค่าขั้นต่ำ" });
  if (video && frameRate === null) findings.push({ severity: "warning", code: "FRAME_RATE_UNAVAILABLE", message: "อ่าน frame rate ไม่ได้" });
  if (!video && !audio) findings.push({ severity: "error", code: "MEDIA_STREAMS_MISSING", message: "ไม่พบ audio หรือ video stream" });
  const errors = findings.filter((finding) => finding.severity === "error").length;
  return { status: errors ? "fail" : findings.length ? "warning" : "pass", summary: { durationSeconds, sizeBytes, video: video ? { codec: video.codec_name || null, width, height, frameRate } : null, audio: audio ? { codec: audio.codec_name || null, channels: finiteNumber(audio.channels), sampleRate: finiteNumber(audio.sample_rate) } : null }, findings, checkedAt: new Date().toISOString() };
}
