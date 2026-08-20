import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/app/:slug/*" element={<App />} />
        <Route path="*" element={<div className="gate-404">Not found.</div>} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
)
