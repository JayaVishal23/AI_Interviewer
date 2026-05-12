import React, { useEffect, useState } from "react";
import Nav from "./Nav";
import "./CSS/interview.css";
import Getwebcam from "./Getwebcam";
import toast from "react-hot-toast";
import Recordaudio from "./Recordaudio";
import { useRef } from "react";
import endImg from "../assets/image1.png";
import mute from "../assets/image2.png";
import axios from "axios";
import { useNavigate } from "react-router-dom";

const Interview = () => {
  const [inpval, setInpval] = useState("");
  const [canRecord, setCanRecord] = useState(true);
  const [includeVideo, setincludeVideo] = useState(false);
  const [includeFeedback, setincludeFeedback] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [streamingMessage, setStreamingMessage] = useState("");
  const [fillerData, setFillerData] = useState({ total: 0, counts: {} });
  const utteranceRef = useRef(null);
  const [ending, setEnding] = useState(false);
  const backend = import.meta.env.VITE_BACKEND_URL;

  useEffect(() => {
    const savedMessages = localStorage.getItem("chatMessages");
    if (savedMessages) setChatMessages(JSON.parse(savedMessages));
  }, []);

  useEffect(() => {
    const interviewId = localStorage.getItem("interviewId");
    if (!interviewId) {
      setChatMessages([]);
      localStorage.removeItem("chatMessages");
    }
  }, []);

  const inputContainerRef = useRef(null);
  useEffect(() => {
    if (inputContainerRef.current) {
      inputContainerRef.current.scrollTop = inputContainerRef.current.scrollHeight;
    }
  }, [inpval]);

  const navigate = useNavigate();

  const speakMessage = (text) => {
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.pitch = 1;
      utterance.rate = 2;
      utterance.volume = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } else {
      toast.error("Speech synthesis not supported in your browser.");
    }
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  };

  const handleRecord = (status) => setCanRecord(status);

  // Called on each streaming chunk — updates the live message display
  const handleStreamChunk = (text) => setStreamingMessage(text);

  // Called when streaming finishes — finalizes message, triggers TTS
  const handleNewMessage = (aiMessage) => {
    setChatMessages((prev) => {
      const updated = [...prev, { sender: "ai", text: aiMessage }];
      localStorage.setItem("chatMessages", JSON.stringify(updated));
      return updated;
    });
    setStreamingMessage("");
    handleRecord(true);
    speakMessage(aiMessage);
  };

  const handleFillerUpdate = (data) => setFillerData(data);

  const endMeeting = async () => {
    if (ending) return;
    setEnding(true);
    try {
      const response = await axios.post(
        `${backend}/interview/end`,
        { interviewId: localStorage.getItem("interviewId"), feedback: "false" },
        { withCredentials: true }
      );
      alert(response.data.message);
    } catch (err) {
      console.error("End meeting error:", err.response?.data || err.message);
      toast.error("Failed to end interview");
    }
  };

  const displayMessage = streamingMessage || (chatMessages.length > 0 ? chatMessages[chatMessages.length - 1]?.text : null);

  return (
    <div>
      <div>
        <Recordaudio
          inVideo={includeVideo}
          inFeedback={includeFeedback}
          onNewMessage={handleNewMessage}
          onStreamChunk={handleStreamChunk}
          onFillerUpdate={handleFillerUpdate}
          handleRecord={handleRecord}
          canRecord={canRecord}
          setInpval={setInpval}
        />
      </div>

      <div>
        <Nav />
        <div className="interview-page">
          <div className="cam-box">
            <Getwebcam />
          </div>
          <div>
            <div className="user-permissions">
              <div>
                <input
                  type="checkbox"
                  checked={includeVideo}
                  onChange={() => setincludeVideo(!includeVideo)}
                />
                <label>Include Video</label>
              </div>
            </div>
            <div className="chat-box">
              <div className="chat-header">
                <button className="chat-foot-stop" onClick={stopSpeaking}>
                  <img src={mute} className="end-img" />
                </button>
                Interview with AI
                <button className="chat-foot-stop" onClick={endMeeting}>
                  <img src={endImg} className="end-img" />
                </button>
              </div>
              <div className="chat-body">
                {displayMessage ? (
                  <div className="message-row ai">
                    <p className={`message${streamingMessage ? " streaming" : ""}`}>
                      {displayMessage}
                      {streamingMessage && <span className="cursor-blink" />}
                    </p>
                  </div>
                ) : (
                  <div className="message-row ai">
                    <p className="message">
                      Press control to activate mic, after completion press Enter to send answer
                    </p>
                  </div>
                )}

                {fillerData.total > 0 && (
                  <div className="filler-counter">
                    <span className="filler-label">Filler words: {fillerData.total}</span>
                    {Object.entries(fillerData.counts).map(([word, count]) => (
                      <span key={word} className="filler-badge">
                        "{word}" ×{count}
                      </span>
                    ))}
                  </div>
                )}

                {!canRecord && <p className="waiting-msg">⏳ Recording...</p>}
              </div>
              <div className="chat-footer">
                <div className="">
                  <div className="chat-input-container" ref={inputContainerRef}>
                    <div className="chat-input-display">
                      {inpval || "Your speech will appear here..."}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Interview;
