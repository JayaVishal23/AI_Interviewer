import React, { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import toWav from "audiobuffer-to-wav";

const FILLER_WORDS = ["um", "uh", "like", "you know", "basically", "literally", "actually", "right"];

function countFillerWords(text) {
  const lower = text.toLowerCase();
  const counts = {};
  let total = 0;
  FILLER_WORDS.forEach((word) => {
    const matches = lower.match(new RegExp(`\\b${word}\\b`, "g")) || [];
    if (matches.length > 0) {
      counts[word] = matches.length;
      total += matches.length;
    }
  });
  return { total, counts };
}

const Recordaudio = ({
  inVideo,
  inFeedback,
  onNewMessage,
  onStreamChunk,
  onFillerUpdate,
  handleRecord,
  canRecord,
  setInpval,
}) => {
  const [transcript, setTranscript] = useState("");
  const recognitionRef = useRef(null);
  const transcriptRef = useRef("");
  const fillerCountRef = useRef({ total: 0, counts: {} });
  const audioStreamRef = useRef(null);
  const videoStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const videoChunksRef = useRef([]);
  const mediaRecorderRef = useRef(null);
  const mediaRecorderRefVideo = useRef(null);
  const [recording, setRecording] = useState(false);
  const stopCountRef = useRef(0);
  const inVideoRef = useRef(inVideo);
  const inFeedbackRef = useRef(inFeedback);
  const maxRecordingTime = useRef(null);

  const navigate = useNavigate();
  const backend = import.meta.env.VITE_BACKEND_URL;

  useEffect(() => { inVideoRef.current = inVideo; }, [inVideo]);
  useEffect(() => { inFeedbackRef.current = inFeedback; }, [inFeedback]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Control") {
        if (!canRecord) {
          toast.error("Waiting for server response before next recording...");
          return;
        }
        // Reset filler counts for this new recording
        fillerCountRef.current = { total: 0, counts: {} };
        if (onFillerUpdate) onFillerUpdate({ total: 0, counts: {} });

        setRecording(true);
        handleRecord(false);
        startRecording();
        speechToText();

        maxRecordingTime.current = setTimeout(() => {
          setRecording(false);
          stopSpeechToText();
          toast("Recording auto-stopped after 5 minutes");
        }, 300000);
      }
    };

    const handleKeyUp = (e) => {
      if (e.key === "Enter") {
        clearTimeout(maxRecordingTime.current);
        maxRecordingTime.current = null;
        setRecording(false);
        stopSpeechToText();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [canRecord]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: inVideoRef.current ? true : false,
      });
      audioStreamRef.current = stream;

      const mediaRecorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorder.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      mediaRecorder.onstop = handleStop;
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();

      if (inVideoRef.current) {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        videoStreamRef.current = videoStream;
        const mediaRecorderVideo = new MediaRecorder(videoStream);
        videoChunksRef.current = [];
        mediaRecorderVideo.ondataavailable = (e) => videoChunksRef.current.push(e.data);
        mediaRecorderVideo.onstop = handleStop;
        mediaRecorderRefVideo.current = mediaRecorderVideo;
        mediaRecorderVideo.start();
      }
    } catch (err) {
      console.log(err);
      toast.error("Please allow mic and cam permission");
      setRecording(false);
      handleRecord(true);
    }
  };

  const handleStop = async () => {
    stopCountRef.current++;
    if (stopCountRef.current < (inVideoRef.current ? 2 : 1)) return;
    stopCountRef.current = 0;

    const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
    const arrayBuffer = await audioBlob.arrayBuffer();
    const audioCtx = new window.AudioContext();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const wavData = toWav(audioBuffer);
    const wavBlob = new Blob([wavData], { type: "audio/wav" });

    // Append filler word summary to transcript so Gemini references it in feedback
    let enrichedTranscript = transcriptRef.current;
    const filler = fillerCountRef.current;
    if (filler.total > 0) {
      const summary = Object.entries(filler.counts)
        .map(([w, c]) => `"${w}" x${c}`)
        .join(", ");
      enrichedTranscript += `\n[Filler words detected this response: ${summary} — total: ${filler.total}]`;
    }

    const formData = new FormData();
    formData.append("audio", wavBlob, "audio.wav");
    formData.append("transcript", enrichedTranscript);
    formData.append("interviewId", localStorage.getItem("interviewId"));
    formData.append("feedback", inFeedbackRef.current);

    if (inVideoRef.current && videoChunksRef.current.length > 0) {
      const videoBlob = new Blob(videoChunksRef.current, { type: "video/webm" });
      formData.append("video", videoBlob, "video.webm");
    }

    try {
      const response = await fetch(`${backend}/interview/audio`, {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!response.ok) throw new Error("Server error");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let fullText = "";
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop(); // hold incomplete line

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;
          try {
            const data = JSON.parse(jsonStr);
            if (data.text) {
              fullText += data.text;
              if (onStreamChunk) onStreamChunk(fullText);
            }
            if (data.done) {
              onNewMessage(fullText);
            }
            if (data.error) throw new Error("Streaming error from server");
          } catch (_) { /* ignore partial JSON */ }
        }
      }
    } catch (err) {
      console.log(err);
      navigate("/home");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
    if (mediaRecorderRefVideo.current) mediaRecorderRefVideo.current.stop();
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
  };

  const speechToText = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { alert("SpeechRecognition not supported"); return; }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let finalTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        finalTranscript += result[0].transcript + (result.isFinal ? " " : "");
      }

      setTranscript(finalTranscript);
      transcriptRef.current = finalTranscript;
      if (typeof setInpval === "function") setInpval(finalTranscript);

      // Live filler word count
      const fillerData = countFillerWords(finalTranscript);
      fillerCountRef.current = fillerData;
      if (onFillerUpdate) onFillerUpdate(fillerData);
    };

    recognition.onend = () => {
      if (recording) recognition.start();
      else stopRecording();
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopSpeechToText = () => {
    if (recognitionRef.current) recognitionRef.current.stop();
  };

  return <div />;
};

export default Recordaudio;
