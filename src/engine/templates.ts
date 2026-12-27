import { parseMermaid } from './mermaid'
import { layout } from './layout'
import type { DNode, DEdge } from './types'
export interface Template { id: string; name: string; cat: string; blurb: string; mermaid: string }
export const TEMPLATES: Template[] = [
  { id: 'login', name: 'Login with OTP', cat: 'Software', blurb: 'Email, OTP, lockout after 3 tries', mermaid: 'flowchart TD\nS([Start]) --> E[Enter email]\nE --> O[Send OTP]\nO --> C{Code correct?}\nC -->|yes| D([Dashboard])\nC -->|no| T{3 failures?}\nT -->|no| O\nT -->|yes| L[Lock account 15 min]\nL --> R[Offer password recovery]' },
  { id: 'arch', name: 'Web app architecture', cat: 'Software', blurb: 'Client, API, database, queue, cache', mermaid: 'flowchart LR\nU((User)) --> W(Web app)\nW --> G(API gateway)\nG --> A(Auth service)\nG --> B(Orders service)\nB --> DB[(Orders DB)]\nB --> Q[Queue]\nQ --> N(Notifier)\nA --> C[(Cache)]' },
  { id: 'cicd', name: 'CI/CD pipeline', cat: 'Software', blurb: 'Commit to production', mermaid: 'flowchart LR\nS([Commit]) --> B[Build]\nB --> T[Test]\nT --> Q{Pass?}\nQ -->|yes| D[Deploy staging]\nQ -->|no| F[Notify author]\nD --> P{Approve?}\nP -->|yes| R([Production])\nP -->|no| F' },
  { id: 'er', name: 'Shop database', cat: 'Data', blurb: 'Customers, orders, products', mermaid: 'flowchart TD\nC[(Customers)] --> O[(Orders)]\nO --> I[(Order items)]\nP[(Products)] --> I\nS[(Suppliers)] --> P' },
  { id: 'funnel', name: 'Sales funnel', cat: 'Business', blurb: 'Lead to customer', mermaid: 'flowchart TD\nA[Visitors] --> B[Leads]\nB --> C[Qualified]\nC --> D[Proposal]\nD --> E([Customer])' },
  { id: 'mind', name: 'Mind map', cat: 'Learning', blurb: 'Central idea with branches', mermaid: 'flowchart LR\nM((Big idea)) --> A[Branch one]\nM --> B[Branch two]\nM --> C[Branch three]\nA --> A1[Detail]\nB --> B1[Detail]\nC --> C1[Detail]' },
  { id: 'loop', name: 'Counting loop (simulate me)', cat: 'Learning', blurb: 'Press Run to watch variables change', mermaid: 'flowchart TD\nS([Start]) --> I[i = 0]\nI --> D{i < 5}\nD -->|yes| P[print i * i]\nP --> N[i = i + 1]\nN --> D\nD -->|no| E([End])' },
  { id: 'approval', name: 'Approval workflow', cat: 'Business', blurb: 'Request, review, approve or reject', mermaid: 'flowchart TD\nR([Request]) --> M[Manager review]\nM --> D{Approved?}\nD -->|yes| F[Finance check]\nD -->|no| X([Rejected])\nF --> G{Within budget?}\nG -->|yes| A([Approved])\nG -->|no| M' },
]
export function buildTemplate(t: Template): { nodes: DNode[]; edges: DEdge[] } {
  const p = parseMermaid(t.mermaid), pos = layout(p.nodes, p.edges, p.dir === 'LR' ? 'LR' : 'TB')
  return { nodes: p.nodes.map(n => ({ ...n, x: pos[n.id].x, y: pos[n.id].y, w: Math.max(n.w, n.text.length * 8 + 40) })), edges: p.edges }
}
