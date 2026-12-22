import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Header from "./components/Header/Header";
import Footer from "./components/Footer/Footer";
import Home from "./components/Home/Home";
import FrameSelection from "./components/FrameSelection/FrameSelection";
import FitType from "./components/FitType/FitType";
import RequestFrame from "./components/RequestFrame/RequestFrame";
import ModelPreview from "./components/ModelPreview/ModelPreview";
import ScanUpload from "./components/ScanUpload/ScanUpload";
import FrameDownload from "./components/FrameDownload/FrameDownload";
import { frames } from "./data/frames";
import "./App.css";

export default function App() {
  return (
    <Router basename={import.meta.env.BASE_URL}>
      <div className="app">
        <Header />

        <main className="main">
          <div className="main__container">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route
                path="/frames"
                element={<FrameSelection frames={frames} />}
              />
              <Route path="/fit-type" element={<FitType />} />
              <Route path="/request-frame" element={<RequestFrame />} />
              <Route path="/scan" element={<ScanUpload />} />
              <Route path="/preview" element={<ModelPreview />} />
              <Route path="/ready-made" element={<FrameDownload />} />
            </Routes>
          </div>
        </main>

        <Footer />
      </div>
    </Router>
  );
}
