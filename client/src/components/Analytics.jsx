import React, { useEffect, useState } from "react";
import Nav from "./Nav";
import axios from "axios";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import "./CSS/analytics.css";

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="tooltip-label">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: {p.value}/10
        </p>
      ))}
    </div>
  );
};

const Analytics = () => {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const backend = import.meta.env.VITE_BACKEND_URL;

  useEffect(() => {
    const fetch_ = async () => {
      try {
        const resp = await axios.get(`${backend}/interview/analytics`, {
          withCredentials: true,
        });
        setData(resp.data);
      } catch (err) {
        console.log(err);
      } finally {
        setLoading(false);
      }
    };
    fetch_();
  }, []);

  const avgTech =
    data.length > 0
      ? (data.reduce((s, d) => s + (d.technicalScore ?? 0), 0) / data.length).toFixed(1)
      : null;
  const avgComm =
    data.length > 0
      ? (data.reduce((s, d) => s + (d.communicationScore ?? 0), 0) / data.length).toFixed(1)
      : null;

  return (
    <div>
      <Nav />
      <div className="analytics-page">
        <h2 className="analytics-title">Performance Analytics</h2>

        {loading ? (
          <div className="analytics-loading">
            <span className="loader_" />
          </div>
        ) : data.length === 0 ? (
          <div className="analytics-empty">
            <p>No completed interviews with feedback yet.</p>
            <p>Finish an interview session to see your scores here.</p>
          </div>
        ) : (
          <>
            <div className="stat-cards">
              <div className="stat-card">
                <span className="stat-value" style={{ color: "#7c3aed" }}>{avgTech}</span>
                <span className="stat-label">Avg Technical</span>
              </div>
              <div className="stat-card">
                <span className="stat-value" style={{ color: "#06b6d4" }}>{avgComm}</span>
                <span className="stat-label">Avg Communication</span>
              </div>
              <div className="stat-card">
                <span className="stat-value" style={{ color: "#00ff40" }}>{data.length}</span>
                <span className="stat-label">Interviews</span>
              </div>
            </div>

            <div className="chart-container">
              <h3 className="chart-title">Score Trends</h3>
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2a2a2a" />
                  <XAxis dataKey="date" stroke="#888" tick={{ fill: "#aaa" }} />
                  <YAxis domain={[0, 10]} stroke="#888" tick={{ fill: "#aaa" }} ticks={[0,2,4,6,8,10]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ color: "#ccc" }} />
                  <Line
                    type="monotone"
                    dataKey="technicalScore"
                    stroke="#7c3aed"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: "#7c3aed" }}
                    activeDot={{ r: 7 }}
                    name="Technical"
                  />
                  <Line
                    type="monotone"
                    dataKey="communicationScore"
                    stroke="#06b6d4"
                    strokeWidth={2.5}
                    dot={{ r: 5, fill: "#06b6d4" }}
                    activeDot={{ r: 7 }}
                    name="Communication"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="score-cards">
              {data.map((d, i) => (
                <div key={i} className="score-card">
                  <p className="score-card-title">{d.Jtitle}</p>
                  <p className="score-card-date">{d.date}</p>
                  <div className="score-card-row">
                    <span className="score-pill tech">Tech {d.technicalScore ?? "—"}/10</span>
                    <span className="score-pill comm">Comm {d.communicationScore ?? "—"}/10</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Analytics;
