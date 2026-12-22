let mediaRecorder = null;
let recordedChunks = [];
let activeStream = null;
let audioContext = null;
let isAudioOnly = false;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.target !== "offscreen") return;

  if (msg.type === "START_RECORDING") {
    startRecording(msg.streamId, msg.audioOnly)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }));
    return true;
  }

  if (msg.type === "STOP_RECORDING") {
    stopRecording();
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === "REVOKE_BLOB_URL" && msg.url) {
    try {
      URL.revokeObjectURL(msg.url);
    } catch (_) {}
    sendResponse({ ok: true });
    return true;
  }
});

async function startRecording(streamId, audioOnly) {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    throw new Error("ضبط در حال حاضر فعال است.");
  }

  isAudioOnly = Boolean(audioOnly);
  const constraints = {
    audio: {
      mandatory: {
        chromeMediaSource: "tab",
        chromeMediaSourceId: streamId
      }
    },
    video: audioOnly
      ? false
      : {
          mandatory: {
            chromeMediaSource: "tab",
            chromeMediaSourceId: streamId,
            maxWidth: 1920,
            maxHeight: 1080,
            maxFrameRate: 30
          }
        }
  };

  activeStream = await navigator.mediaDevices.getUserMedia(constraints);

  // پخش مجدد صدا تا کاربر همچنان صدای کلاس را بشنود
  try {
    audioContext = new AudioContext();
    const source = audioContext.createMediaStreamSource(activeStream);
    source.connect(audioContext.destination);
  } catch (_) {}

  recordedChunks = [];
  const preferredMime = audioOnly
    ? "audio/webm;codecs=opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm;codecs=vp8,opus";

  mediaRecorder = new MediaRecorder(activeStream, {
    mimeType: preferredMime,
    videoBitsPerSecond: audioOnly ? undefined : 2500000
  });

  mediaRecorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, {
      type: isAudioOnly ? "audio/webm" : "video/webm"
    });
    const url = URL.createObjectURL(blob);
    chrome.runtime.sendMessage({
      type: "DOWNLOAD_RECORDING",
      url,
      audioOnly: isAudioOnly
    });
    cleanupStreams();
  };

  mediaRecorder.start(2000);
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  } else {
    cleanupStreams();
  }
}

function cleanupStreams() {
  if (activeStream) {
    activeStream.getTracks().forEach((t) => t.stop());
    activeStream = null;
  }
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
  mediaRecorder = null;
  recordedChunks = [];
}
