# System

What runs where. Everything stays on the home network: the photo goes from the phone to the laptop and is discarded after it's read.

```mermaid
flowchart LR
  subgraph Phone["Phone browser"]
    UI["Bill Split app<br/>(React)"]
    LS[("localStorage<br/>draft + last 20 splits")]
    UI <--> LS
  end

  subgraph Laptop["Laptop · port 8000"]
    API["FastAPI server"]
    OCR["RapidOCR<br/>(ONNX models)"]
    DIST[["frontend/dist<br/>built app files"]]
    API --> OCR
    API --- DIST
  end

  FILE[/".split.json file<br/>(Downloads)"/]

  UI -- "GET / (app files)" --> API
  UI -- "POST /api/parse (photo)" --> API
  API -- "items, subtotal, tax, tip, total" --> UI
  UI -- "Save split" --> FILE
  FILE -- "Open a saved file" --> UI
```

- The laptop serves both the app files and the one API call. In development, Vite serves the app on :5173 and forwards `/api` to :8000.
- Nothing is stored on the laptop: no database and no uploaded photos.
- Splits live in the browser that made them, unless you save the file and open it elsewhere.
