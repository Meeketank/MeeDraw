# Security
MeeDraw is a static, local first app. No server, no accounts. Imports are parsed as text and never executed; the simulator uses its own expression parser (no eval); exported SVG escapes all text; Mermaid renders with `securityLevel: strict`. AI keys are stored only in this browser and sent only to the address you enter. Data in IndexedDB is not encrypted.
Report problems by opening a private security advisory on the repository.
