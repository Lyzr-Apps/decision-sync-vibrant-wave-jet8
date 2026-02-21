'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { listSchedules, getSchedule, getScheduleLogs, pauseSchedule, resumeSchedule, triggerScheduleNow, cronToHuman, Schedule, ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Slider } from '@/components/ui/slider'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, ChevronDown, ChevronUp, ChevronRight, AlertTriangle, CheckCircle2, XCircle, Clock, Play, Pause, RotateCcw, Search, Filter, Terminal, Shield, Zap, Activity, Settings, Server, History, LayoutDashboard, RefreshCw, Send, X } from 'lucide-react'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const AGENT_IDS = {
  DECISION_ORCHESTRATOR: '69995828fc4ac560ff186435',
  VERIFICATION_PIPELINE: '699958297929f75fa2684e39',
  CLOUD_CONTROLLER: '69995829f43190cdde8496d2',
} as const

const SCHEDULE_ID = '69995830399dfadeac37e1c1'

const AGENTS_INFO = [
  { id: AGENT_IDS.DECISION_ORCHESTRATOR, name: 'Decision Orchestrator', purpose: 'Multi-perspective infrastructure decision analysis' },
  { id: AGENT_IDS.VERIFICATION_PIPELINE, name: 'Verification Pipeline', purpose: 'Decision health monitoring and verification' },
  { id: AGENT_IDS.CLOUD_CONTROLLER, name: 'Alexa Cloud Controller', purpose: 'Server command execution and cloud operations' },
]

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DecisionEntry {
  id: string
  timestamp: string
  problem: string
  recommendation: string
  confidence_score: number
  decision_type: string
  risk_summary: string
  cost_impact: string
  architecture_notes: string
  trade_offs: string
  conditions: string
  dissenting_views: string
  verification_status: 'PENDING' | 'VERIFIED' | 'DEGRADED' | 'CRITICAL'
}

interface CommandEntry {
  id: string
  timestamp: string
  command: string
  action_type: string
  service_name: string
  execution_plan: string
  risk_level: string
  estimated_impact: string
  rollback_instructions: string
  requires_confirmation: boolean
  parameters: string
  success: boolean
}

type ScreenId = 'console' | 'server' | 'log' | 'settings'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseAgentResponse(result: AIAgentResponse): Record<string, any> {
  if (!result.success) return {}
  const data = result.response?.result
  if (!data) return {}
  if (typeof data === 'string') {
    try { return JSON.parse(data) } catch { return { text: data } }
  }
  if (data.text && typeof data.text === 'string') {
    try { return JSON.parse(data.text) } catch { return data }
  }
  return data
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

function formatTimestamp(ts: string): string {
  try {
    const d = new Date(ts)
    return d.toLocaleString()
  } catch {
    return ts
  }
}

// ---------------------------------------------------------------------------
// Markdown Renderer
// ---------------------------------------------------------------------------

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Badge Components
// ---------------------------------------------------------------------------

function ConfidenceBadge({ score }: { score: number }) {
  const numScore = typeof score === 'number' ? score : parseFloat(String(score)) || 0
  if (numScore >= 75) {
    return <Badge className="bg-green-500/20 text-green-400 border-green-500/30 hover:bg-green-500/30">{numScore}% Confidence</Badge>
  }
  if (numScore >= 50) {
    return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/30">{numScore}% Confidence</Badge>
  }
  return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30">{numScore}% Confidence</Badge>
}

function VerificationBadge({ status }: { status: string }) {
  const s = (status ?? 'PENDING').toUpperCase()
  if (s === 'VERIFIED') return <Badge className="bg-green-500/20 text-green-400 border-green-500/30 hover:bg-green-500/30"><CheckCircle2 className="w-3 h-3 mr-1" />{s}</Badge>
  if (s === 'DEGRADED') return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/30"><AlertTriangle className="w-3 h-3 mr-1" />{s}</Badge>
  if (s === 'CRITICAL') return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30"><XCircle className="w-3 h-3 mr-1" />{s}</Badge>
  return <Badge className="bg-muted text-muted-foreground border-border hover:bg-muted/80"><Clock className="w-3 h-3 mr-1" />{s}</Badge>
}

function RiskBadge({ level }: { level: string }) {
  const l = (level ?? 'UNKNOWN').toUpperCase()
  if (l === 'LOW') return <Badge className="bg-green-500/20 text-green-400 border-green-500/30 hover:bg-green-500/30">{l}</Badge>
  if (l === 'MEDIUM') return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 hover:bg-yellow-500/30">{l}</Badge>
  if (l === 'HIGH') return <Badge className="bg-orange-500/20 text-orange-400 border-orange-500/30 hover:bg-orange-500/30">{l}</Badge>
  if (l === 'CRITICAL') return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 hover:bg-red-500/30">{l}</Badge>
  return <Badge className="bg-muted text-muted-foreground border-border">{l}</Badge>
}

// ---------------------------------------------------------------------------
// Sample Data
// ---------------------------------------------------------------------------

const SAMPLE_DECISIONS: DecisionEntry[] = [
  {
    id: 'sample-1',
    timestamp: new Date(Date.now() - 3600000).toISOString(),
    problem: 'Should we migrate our primary database from PostgreSQL to CockroachDB for better horizontal scaling?',
    recommendation: 'Proceed with CockroachDB migration in phases. Start with read replicas, then migrate write workloads after 2 weeks of validation.',
    confidence_score: 82,
    decision_type: 'Infrastructure Migration',
    risk_summary: 'Medium risk due to query compatibility. 15% of stored procedures need rewriting. Rollback window is 48 hours.',
    cost_impact: 'Monthly cost increases by $2,400 but eliminates need for $8,000/mo manual scaling operations. Net savings: $5,600/mo.',
    architecture_notes: 'CockroachDB supports PostgreSQL wire protocol. Existing connection pooling via PgBouncer will need replacement with built-in connection management.',
    trade_offs: 'Better horizontal scaling and geo-distribution vs. slightly higher query latency for single-region reads. Loss of some PostgreSQL-specific extensions.',
    conditions: 'Only proceed if staging environment validation passes all 847 integration tests. Requires DBA sign-off on query migration plan.',
    dissenting_views: 'Senior DBA recommends Citus extension instead, arguing it preserves PostgreSQL compatibility. DevOps team prefers CockroachDB for operational simplicity.',
    verification_status: 'VERIFIED',
  },
  {
    id: 'sample-2',
    timestamp: new Date(Date.now() - 7200000).toISOString(),
    problem: 'Our Kubernetes cluster is hitting resource limits. Should we scale vertically or add more nodes?',
    recommendation: 'Add 3 additional c5.2xlarge nodes with spot instance mix (70/30). Implement cluster autoscaler with custom metrics.',
    confidence_score: 91,
    decision_type: 'Capacity Planning',
    risk_summary: 'Low risk. Spot instance interruption rate for c5.2xlarge is under 3%. Node anti-affinity rules prevent single-AZ concentration.',
    cost_impact: 'Estimated $1,200/mo increase. Spot instances save 60% vs on-demand. Vertical scaling would cost $3,800/mo for equivalent capacity.',
    architecture_notes: 'Current cluster: 5 nodes, 78% CPU utilization average. Adding 3 nodes brings utilization to healthy 52% with room for burst traffic.',
    trade_offs: 'Horizontal scaling adds operational complexity but provides better fault tolerance. Vertical scaling is simpler but creates larger blast radius.',
    conditions: 'Deploy PodDisruptionBudgets before adding spot nodes. Update HPA thresholds to match new capacity.',
    dissenting_views: 'Platform team suggests migrating to Fargate for serverless approach. Cost analysis shows Fargate would be 2.3x more expensive at current scale.',
    verification_status: 'PENDING',
  },
  {
    id: 'sample-3',
    timestamp: new Date(Date.now() - 10800000).toISOString(),
    problem: 'Multiple microservices are experiencing cascading failures during peak traffic. What resilience pattern should we implement?',
    recommendation: 'Implement circuit breaker pattern with Istio service mesh. Add bulkhead isolation for critical payment and auth services.',
    confidence_score: 67,
    decision_type: 'Reliability Engineering',
    risk_summary: 'High complexity risk. Service mesh introduces new failure modes. Requires extensive testing of circuit breaker thresholds.',
    cost_impact: 'Istio sidecar proxies add ~128MB memory per pod. Estimated infrastructure cost increase: $800/mo. Reduced incident cost: ~$15,000/mo.',
    architecture_notes: 'Current architecture has 23 microservices with synchronous REST calls. Recommend async messaging for 8 non-critical service interactions.',
    trade_offs: 'Circuit breakers prevent cascade but may cause false positives during deployment rollouts. Need careful threshold tuning.',
    conditions: 'Requires observability stack upgrade. Must have distributed tracing operational before enabling circuit breakers.',
    dissenting_views: 'Some engineers prefer implementing retry logic at application level. This approach is simpler but does not address the root cause of cascading failures.',
    verification_status: 'DEGRADED',
  },
]

const SAMPLE_COMMANDS: CommandEntry[] = [
  {
    id: 'cmd-1',
    timestamp: new Date(Date.now() - 1800000).toISOString(),
    command: 'Scale web-frontend deployment to 8 replicas',
    action_type: 'SCALE',
    service_name: 'web-frontend',
    execution_plan: '1. Validate current replica count (4)\n2. Update deployment spec to 8 replicas\n3. Monitor rollout progress\n4. Verify health checks pass',
    risk_level: 'LOW',
    estimated_impact: 'Doubles frontend capacity. Expected 2-minute rollout. No downtime.',
    rollback_instructions: 'kubectl scale deployment web-frontend --replicas=4',
    requires_confirmation: false,
    parameters: 'replicas=8, strategy=RollingUpdate, maxSurge=25%',
    success: true,
  },
  {
    id: 'cmd-2',
    timestamp: new Date(Date.now() - 5400000).toISOString(),
    command: 'Restart api-gateway service in production',
    action_type: 'RESTART',
    service_name: 'api-gateway',
    execution_plan: '1. Drain active connections\n2. Rolling restart of pods\n3. Validate endpoint health\n4. Restore traffic routing',
    risk_level: 'MEDIUM',
    estimated_impact: 'Brief connection drops during pod cycling. 30-second impact window per pod.',
    rollback_instructions: 'kubectl rollout undo deployment api-gateway',
    requires_confirmation: true,
    parameters: 'strategy=RollingRestart, gracePeriod=30s',
    success: true,
  },
]

// ---------------------------------------------------------------------------
// Navigation Sidebar
// ---------------------------------------------------------------------------

function NavSidebar({ activeScreen, onNavigate, activeAgentId }: {
  activeScreen: ScreenId
  onNavigate: (screen: ScreenId) => void
  activeAgentId: string | null
}) {
  const navItems: { id: ScreenId; label: string; icon: React.ReactNode }[] = [
    { id: 'console', label: 'Decision Console', icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'server', label: 'Server Control', icon: <Server className="w-5 h-5" /> },
    { id: 'log', label: 'Decision Log', icon: <History className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ]

  return (
    <div className="w-64 min-h-screen flex flex-col border-r border-border" style={{ background: 'hsl(231 18% 12%)' }}>
      <div className="p-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-9 h-9 rounded-lg bg-primary/20 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-foreground">DecisionOps</h1>
            <p className="text-xs text-muted-foreground">Command Center</p>
          </div>
        </div>
      </div>

      <Separator className="mx-4" />

      <nav className="flex-1 p-4 space-y-1">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${activeScreen === item.id ? 'bg-primary/15 text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>

      <Separator className="mx-4" />

      <div className="p-4">
        <p className="text-xs font-medium text-muted-foreground mb-3 uppercase tracking-wider">Agents</p>
        <div className="space-y-2">
          {AGENTS_INFO.map((agent) => (
            <div key={agent.id} className="flex items-start gap-2">
              <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${activeAgentId === agent.id ? 'bg-green-400 shadow-sm shadow-green-400/50' : 'bg-muted-foreground/40'}`} />
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{agent.name}</p>
                <p className="text-xs text-muted-foreground leading-tight">{agent.purpose}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Decision Console Screen
// ---------------------------------------------------------------------------

function DecisionConsoleScreen({
  decisions, setDecisions, activeAgentId, setActiveAgentId, showSample,
}: {
  decisions: DecisionEntry[]
  setDecisions: React.Dispatch<React.SetStateAction<DecisionEntry[]>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
  showSample: boolean
}) {
  const [problemText, setProblemText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentDecision, setCurrentDecision] = useState<DecisionEntry | null>(null)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ risk: false, cost: false, architecture: false })
  const [degradedAlert, setDegradedAlert] = useState<string | null>(null)

  const displayDecisions = showSample ? SAMPLE_DECISIONS : decisions

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const handleAnalyze = async () => {
    if (!problemText.trim()) return
    setLoading(true)
    setError(null)
    setActiveAgentId(AGENT_IDS.DECISION_ORCHESTRATOR)

    try {
      const result = await callAIAgent(problemText, AGENT_IDS.DECISION_ORCHESTRATOR)
      const data = parseAgentResponse(result)

      const entry: DecisionEntry = {
        id: generateId(),
        timestamp: new Date().toISOString(),
        problem: problemText,
        recommendation: data?.recommendation ?? 'No recommendation generated.',
        confidence_score: typeof data?.confidence_score === 'number' ? data.confidence_score : parseFloat(String(data?.confidence_score)) || 0,
        decision_type: data?.decision_type ?? 'General',
        risk_summary: data?.risk_summary ?? '',
        cost_impact: data?.cost_impact ?? '',
        architecture_notes: data?.architecture_notes ?? '',
        trade_offs: data?.trade_offs ?? '',
        conditions: data?.conditions ?? '',
        dissenting_views: data?.dissenting_views ?? '',
        verification_status: 'PENDING',
      }

      setCurrentDecision(entry)
      setDecisions(prev => [entry, ...prev])
      setOpenSections({ risk: true, cost: false, architecture: false })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze decision')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const displayDecision = showSample && !currentDecision ? SAMPLE_DECISIONS[0] : currentDecision

  return (
    <div className="flex gap-6 h-full">
      {/* Left: Decision Workspace */}
      <div className="flex-1 min-w-0 space-y-6">
        {/* Degraded Alert Banner */}
        {degradedAlert && (
          <div className="flex items-center gap-3 p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/30">
            <AlertTriangle className="w-5 h-5 text-yellow-400 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium text-yellow-400">Verification Alert</p>
              <p className="text-xs text-yellow-400/70">{degradedAlert}</p>
            </div>
            <button onClick={() => setDegradedAlert(null)} className="text-yellow-400/60 hover:text-yellow-400"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Input Area */}
        <Card className="border-border bg-card shadow-lg">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary" />
              Decision Analysis
            </CardTitle>
            <CardDescription className="text-muted-foreground text-sm">Describe your infrastructure decision and get multi-perspective AI analysis with risk assessment, cost impact, and architecture recommendations.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              placeholder="Describe your infrastructure decision... e.g., 'Should we migrate from a monolithic architecture to microservices for our payment processing system?'"
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              className="min-h-[120px] bg-secondary/30 border-border text-foreground placeholder:text-muted-foreground resize-none focus:ring-primary"
              rows={5}
            />
            <div className="flex items-center gap-3">
              <Button onClick={handleAnalyze} disabled={loading || !problemText.trim()} className="bg-primary text-primary-foreground hover:bg-primary/90 px-6">
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Analyzing across 3 AI perspectives...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Analyze & Decide
                  </>
                )}
              </Button>
              {error && (
                <p className="text-sm text-destructive flex items-center gap-1">
                  <XCircle className="w-4 h-4" /> {error}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Loading Indicator */}
        {loading && (
          <Card className="border-primary/30 bg-primary/5 shadow-lg">
            <CardContent className="py-8 flex flex-col items-center justify-center gap-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" style={{ animationDelay: '0.2s' }} />
                <div className="w-2 h-2 rounded-full bg-primary animate-pulse" style={{ animationDelay: '0.4s' }} />
              </div>
              <p className="text-sm text-primary font-medium">Synthesizing decision from multiple AI perspectives...</p>
              <p className="text-xs text-muted-foreground">Evaluating risk, cost, and architecture trade-offs</p>
            </CardContent>
          </Card>
        )}

        {/* Decision Output */}
        {displayDecision && !loading && (
          <Card className="border-border bg-card shadow-lg">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-lg font-bold tracking-tight">Recommendation</CardTitle>
                  <div className="flex items-center gap-2 mt-2">
                    <ConfidenceBadge score={displayDecision.confidence_score} />
                    <Badge className="bg-secondary text-secondary-foreground border-border">{displayDecision.decision_type}</Badge>
                    <VerificationBadge status={displayDecision.verification_status} />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                {renderMarkdown(displayDecision.recommendation)}
              </div>

              {/* Trade-offs */}
              {displayDecision.trade_offs && (
                <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Trade-offs</p>
                  {renderMarkdown(displayDecision.trade_offs)}
                </div>
              )}

              {/* Conditions */}
              {displayDecision.conditions && (
                <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Conditions</p>
                  {renderMarkdown(displayDecision.conditions)}
                </div>
              )}

              {/* Dissenting Views */}
              {displayDecision.dissenting_views && (
                <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Dissenting Views</p>
                  {renderMarkdown(displayDecision.dissenting_views)}
                </div>
              )}

              <Separator />

              {/* Collapsible: Risk */}
              <Collapsible open={openSections.risk} onOpenChange={() => toggleSection('risk')}>
                <CollapsibleTrigger className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-secondary/30 transition-colors">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-yellow-400" />
                    <span className="text-sm font-semibold">Risk Assessment</span>
                  </div>
                  {openSections.risk ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </CollapsibleTrigger>
                <CollapsibleContent className="px-3 pb-3">
                  <div className="p-3 rounded-lg bg-secondary/20 border border-border mt-1">
                    {renderMarkdown(displayDecision.risk_summary)}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Collapsible: Cost */}
              <Collapsible open={openSections.cost} onOpenChange={() => toggleSection('cost')}>
                <CollapsibleTrigger className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-secondary/30 transition-colors">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-green-400" />
                    <span className="text-sm font-semibold">Cost Impact</span>
                  </div>
                  {openSections.cost ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </CollapsibleTrigger>
                <CollapsibleContent className="px-3 pb-3">
                  <div className="p-3 rounded-lg bg-secondary/20 border border-border mt-1">
                    {renderMarkdown(displayDecision.cost_impact)}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Collapsible: Architecture */}
              <Collapsible open={openSections.architecture} onOpenChange={() => toggleSection('architecture')}>
                <CollapsibleTrigger className="w-full flex items-center justify-between p-3 rounded-lg hover:bg-secondary/30 transition-colors">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold">Architecture Notes</span>
                  </div>
                  {openSections.architecture ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </CollapsibleTrigger>
                <CollapsibleContent className="px-3 pb-3">
                  <div className="p-3 rounded-lg bg-secondary/20 border border-border mt-1">
                    {renderMarkdown(displayDecision.architecture_notes)}
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>
        )}

        {/* Empty State */}
        {!displayDecision && !loading && (
          <Card className="border-border bg-card shadow-lg">
            <CardContent className="py-16 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
                <Shield className="w-8 h-8 text-primary/60" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">Ready for Analysis</h3>
              <p className="text-sm text-muted-foreground max-w-md">Submit your infrastructure decision above to receive multi-perspective AI analysis with risk assessment, cost impact, and architecture recommendations.</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right: Recent History */}
      <div className="w-[320px] flex-shrink-0">
        <Card className="border-border bg-card shadow-lg h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold tracking-tight flex items-center gap-2">
              <History className="w-4 h-4 text-muted-foreground" />
              Recent Decisions
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="h-[calc(100vh-220px)]">
              <div className="px-4 pb-4 space-y-3">
                {displayDecisions.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-xs text-muted-foreground">No decisions yet</p>
                  </div>
                ) : (
                  displayDecisions.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => {
                        setCurrentDecision(d)
                        setOpenSections({ risk: false, cost: false, architecture: false })
                      }}
                      className={`w-full text-left p-3 rounded-lg border transition-all duration-200 hover:border-primary/30 hover:bg-secondary/30 ${currentDecision?.id === d.id ? 'border-primary/40 bg-primary/5' : 'border-border bg-secondary/10'}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <VerificationBadge status={d.verification_status} />
                        <span className="text-xs text-muted-foreground">{formatTimestamp(d.timestamp)}</span>
                      </div>
                      <p className="text-xs font-medium text-foreground line-clamp-2 mb-1">{d.problem}</p>
                      <div className="flex items-center gap-2">
                        <ConfidenceBadge score={d.confidence_score} />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Server Control Screen
// ---------------------------------------------------------------------------

function ServerControlScreen({
  commands, setCommands, activeAgentId, setActiveAgentId, showSample,
}: {
  commands: CommandEntry[]
  setCommands: React.Dispatch<React.SetStateAction<CommandEntry[]>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
  showSample: boolean
}) {
  const [commandText, setCommandText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [currentResult, setCurrentResult] = useState<CommandEntry | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const displayCommands = showSample ? SAMPLE_COMMANDS : commands

  const handleExecute = async () => {
    if (!commandText.trim()) return
    setLoading(true)
    setError(null)
    setStatusMsg(null)
    setActiveAgentId(AGENT_IDS.CLOUD_CONTROLLER)

    try {
      const result = await callAIAgent(commandText, AGENT_IDS.CLOUD_CONTROLLER)
      const data = parseAgentResponse(result)

      const entry: CommandEntry = {
        id: generateId(),
        timestamp: new Date().toISOString(),
        command: commandText,
        action_type: data?.action_type ?? 'UNKNOWN',
        service_name: data?.service_name ?? 'N/A',
        execution_plan: data?.execution_plan ?? '',
        risk_level: data?.risk_level ?? 'UNKNOWN',
        estimated_impact: data?.estimated_impact ?? '',
        rollback_instructions: data?.rollback_instructions ?? '',
        requires_confirmation: data?.requires_confirmation ?? false,
        parameters: data?.parameters ?? '',
        success: result.success,
      }

      setCurrentResult(entry)
      setCommands(prev => [entry, ...prev])
      setStatusMsg(result.success ? 'Command processed successfully' : 'Command execution returned with warnings')
      setCommandText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to execute command')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const displayResult = showSample && !currentResult ? SAMPLE_COMMANDS[0] : currentResult

  const mockServers = [
    { name: 'web-frontend', status: 'Running', cpu: '45%', memory: '62%', pods: 4 },
    { name: 'api-gateway', status: 'Running', cpu: '38%', memory: '55%', pods: 3 },
    { name: 'auth-service', status: 'Running', cpu: '22%', memory: '41%', pods: 2 },
    { name: 'payment-svc', status: 'Warning', cpu: '78%', memory: '85%', pods: 3 },
  ]

  return (
    <div className="space-y-6">
      {/* Terminal Input */}
      <Card className="border-border bg-card shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Terminal className="w-5 h-5 text-primary" />
            Cloud Command Terminal
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">Execute server commands through the Alexa Cloud Controller agent. Commands are analyzed for risk before execution.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3">
            <div className="flex-1 relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono text-sm">$</div>
              <Input
                placeholder="Enter server command... e.g., 'Scale web-frontend deployment to 8 replicas'"
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !loading) handleExecute() }}
                className="pl-8 font-mono bg-secondary/30 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary"
              />
            </div>
            <Button onClick={handleExecute} disabled={loading || !commandText.trim()} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span className="ml-2">{loading ? 'Executing...' : 'Execute'}</span>
            </Button>
          </div>
          {error && <p className="text-sm text-destructive flex items-center gap-1"><XCircle className="w-4 h-4" /> {error}</p>}
          {statusMsg && <p className="text-sm text-green-400 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> {statusMsg}</p>}
        </CardContent>
      </Card>

      {/* Loading */}
      {loading && (
        <Card className="border-primary/30 bg-primary/5 shadow-lg">
          <CardContent className="py-6 flex items-center justify-center gap-3">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <p className="text-sm text-primary font-medium">Analyzing command risk and preparing execution plan...</p>
          </CardContent>
        </Card>
      )}

      {/* Command Result */}
      {displayResult && !loading && (
        <Card className="border-border bg-card shadow-lg">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-bold tracking-tight">Command Result</CardTitle>
              <div className="flex items-center gap-2">
                <RiskBadge level={displayResult.risk_level} />
                {displayResult.requires_confirmation && <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Requires Confirmation</Badge>}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Terminal-style output */}
            <div className="rounded-lg bg-secondary/40 border border-border font-mono text-sm p-4 space-y-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="text-green-400">$</span>
                <span className="text-foreground">{displayResult.command}</span>
              </div>
              <Separator className="my-2" />
              <div className="space-y-1">
                <div><span className="text-muted-foreground">Action: </span><span className="text-primary">{displayResult.action_type}</span></div>
                <div><span className="text-muted-foreground">Service: </span><span className="text-foreground">{displayResult.service_name}</span></div>
                {displayResult.parameters && <div><span className="text-muted-foreground">Params: </span><span className="text-foreground">{displayResult.parameters}</span></div>}
              </div>
            </div>

            {/* Execution Plan */}
            {displayResult.execution_plan && (
              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Execution Plan</p>
                {renderMarkdown(displayResult.execution_plan)}
              </div>
            )}

            {/* Estimated Impact */}
            {displayResult.estimated_impact && (
              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Estimated Impact</p>
                {renderMarkdown(displayResult.estimated_impact)}
              </div>
            )}

            {/* Rollback */}
            {displayResult.rollback_instructions && (
              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Rollback Instructions</p>
                <code className="text-xs text-foreground font-mono">{displayResult.rollback_instructions}</code>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Empty state for results */}
      {!displayResult && !loading && (
        <Card className="border-border bg-card shadow-lg">
          <CardContent className="py-12 flex flex-col items-center justify-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <Terminal className="w-7 h-7 text-primary/60" />
            </div>
            <h3 className="text-base font-semibold text-foreground mb-1">No Commands Executed</h3>
            <p className="text-sm text-muted-foreground max-w-md">Enter a server command above to analyze and execute through the Cloud Controller.</p>
          </CardContent>
        </Card>
      )}

      {/* Server Status Grid + Recent Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Server Status */}
        <Card className="border-border bg-card shadow-lg">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold tracking-tight flex items-center gap-2">
              <Server className="w-4 h-4 text-muted-foreground" />
              Server Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {mockServers.map((srv) => (
                <div key={srv.name} className="flex items-center justify-between p-3 rounded-lg bg-secondary/20 border border-border">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${srv.status === 'Running' ? 'bg-green-400' : 'bg-yellow-400'}`} />
                    <div>
                      <p className="text-sm font-medium font-mono">{srv.name}</p>
                      <p className="text-xs text-muted-foreground">{srv.pods} pods</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span>CPU: <span className={`font-medium ${parseInt(srv.cpu) > 70 ? 'text-yellow-400' : 'text-foreground'}`}>{srv.cpu}</span></span>
                    <span>MEM: <span className={`font-medium ${parseInt(srv.memory) > 80 ? 'text-yellow-400' : 'text-foreground'}`}>{srv.memory}</span></span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Recent Commands */}
        <Card className="border-border bg-card shadow-lg">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold tracking-tight flex items-center gap-2">
              <History className="w-4 h-4 text-muted-foreground" />
              Recent Commands
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[280px]">
              <div className="space-y-3">
                {displayCommands.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-xs text-muted-foreground">No commands executed yet</p>
                  </div>
                ) : (
                  displayCommands.map((cmd) => (
                    <div key={cmd.id} className="p-3 rounded-lg bg-secondary/20 border border-border">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          {cmd.success ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400" /> : <XCircle className="w-3.5 h-3.5 text-destructive" />}
                          <span className="text-xs font-medium font-mono text-foreground truncate max-w-[200px]">{cmd.command}</span>
                        </div>
                        <RiskBadge level={cmd.risk_level} />
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                        <span>{cmd.service_name}</span>
                        <span>{formatTimestamp(cmd.timestamp)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Decision Log Screen
// ---------------------------------------------------------------------------

function DecisionLogScreen({
  decisions, showSample,
}: {
  decisions: DecisionEntry[]
  showSample: boolean
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set())

  const displayDecisions = showSample ? SAMPLE_DECISIONS : decisions

  const filteredDecisions = displayDecisions.filter((d) => {
    if (statusFilter !== 'all' && d.verification_status.toLowerCase() !== statusFilter.toLowerCase()) return false
    if (searchTerm && !d.problem.toLowerCase().includes(searchTerm.toLowerCase()) && !d.recommendation.toLowerCase().includes(searchTerm.toLowerCase())) return false
    return true
  })

  const toggleRow = (id: string) => {
    setExpandedRows(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="space-y-6">
      <Card className="border-border bg-card shadow-lg">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
              <History className="w-5 h-5 text-primary" />
              Decision Log
            </CardTitle>
            <Badge className="bg-secondary text-secondary-foreground border-border">{filteredDecisions.length} {filteredDecisions.length === 1 ? 'decision' : 'decisions'}</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filter Bar */}
          <div className="flex items-center gap-3 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search decisions..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-secondary/30 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px] bg-secondary/30 border-border">
                <Filter className="w-4 h-4 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Filter status" />
              </SelectTrigger>
              <SelectContent className="bg-popover border-border">
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="verified">Verified</SelectItem>
                <SelectItem value="degraded">Degraded</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Table */}
          {filteredDecisions.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <History className="w-7 h-7 text-primary/60" />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-1">No decisions yet</h3>
              <p className="text-sm text-muted-foreground">Submit your first problem on the Console to see it here.</p>
            </div>
          ) : (
            <ScrollArea className="h-[calc(100vh-320px)]">
              <div className="space-y-2">
                {filteredDecisions.map((d) => {
                  const isExpanded = expandedRows.has(d.id)
                  return (
                    <div key={d.id} className="rounded-lg border border-border overflow-hidden">
                      <button
                        onClick={() => toggleRow(d.id)}
                        className="w-full flex items-center gap-4 p-4 hover:bg-secondary/20 transition-colors text-left"
                      >
                        <ChevronRight className={`w-4 h-4 text-muted-foreground flex-shrink-0 transition-transform duration-200 ${isExpanded ? 'rotate-90' : ''}`} />
                        <span className="text-xs text-muted-foreground w-[140px] flex-shrink-0">{formatTimestamp(d.timestamp)}</span>
                        <span className="text-sm font-medium text-foreground flex-1 truncate">{d.problem}</span>
                        <span className="text-xs text-muted-foreground truncate max-w-[200px]">{d.recommendation.substring(0, 60)}...</span>
                        <ConfidenceBadge score={d.confidence_score} />
                        <VerificationBadge status={d.verification_status} />
                      </button>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t border-border bg-secondary/10 space-y-4">
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Problem</p>
                            <p className="text-sm text-foreground">{d.problem}</p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Full Recommendation</p>
                            <div className="p-3 rounded-lg bg-secondary/30 border border-border">
                              {renderMarkdown(d.recommendation)}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {d.risk_summary && (
                              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Risk Summary</p>
                                {renderMarkdown(d.risk_summary)}
                              </div>
                            )}
                            {d.cost_impact && (
                              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Cost Impact</p>
                                {renderMarkdown(d.cost_impact)}
                              </div>
                            )}
                            {d.architecture_notes && (
                              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Architecture Notes</p>
                                {renderMarkdown(d.architecture_notes)}
                              </div>
                            )}
                            {d.trade_offs && (
                              <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Trade-offs</p>
                                {renderMarkdown(d.trade_offs)}
                              </div>
                            )}
                          </div>
                          {d.conditions && (
                            <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Conditions</p>
                              {renderMarkdown(d.conditions)}
                            </div>
                          )}
                          {d.dissenting_views && (
                            <div className="p-3 rounded-lg bg-secondary/20 border border-border">
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Dissenting Views</p>
                              {renderMarkdown(d.dissenting_views)}
                            </div>
                          )}
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge className="bg-secondary text-secondary-foreground border-border">{d.decision_type}</Badge>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Settings Screen
// ---------------------------------------------------------------------------

function SettingsScreen() {
  const [scheduleData, setScheduleData] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [scheduleMsg, setScheduleMsg] = useState<string | null>(null)
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [triggerLoading, setTriggerLoading] = useState(false)
  const [toggleLoading, setToggleLoading] = useState(false)

  // Config fields (local state only)
  const [cloudEndpoint, setCloudEndpoint] = useState('https://api.cloud.example.com/v1')
  const [authToken, setAuthToken] = useState('')
  const [confidenceMin, setConfidenceMin] = useState([60])

  const loadSchedule = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await getSchedule(SCHEDULE_ID)
      if (result.success && result.schedule) {
        setScheduleData(result.schedule)
      } else {
        setScheduleError(result.error ?? 'Failed to load schedule')
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to load schedule')
    } finally {
      setScheduleLoading(false)
    }
  }, [])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    try {
      const result = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
      if (result.success) {
        setLogs(Array.isArray(result.executions) ? result.executions : [])
      }
    } catch {
      // Silently handle
    } finally {
      setLogsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSchedule()
    loadLogs()
  }, [loadSchedule, loadLogs])

  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setToggleLoading(true)
    setScheduleMsg(null)
    setScheduleError(null)
    try {
      if (scheduleData.is_active) {
        await pauseSchedule(SCHEDULE_ID)
        setScheduleMsg('Schedule paused successfully')
      } else {
        await resumeSchedule(SCHEDULE_ID)
        setScheduleMsg('Schedule resumed successfully')
      }
      // Always refresh after toggle
      await loadSchedule()
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to toggle schedule')
    } finally {
      setToggleLoading(false)
    }
  }

  const handleTriggerNow = async () => {
    setTriggerLoading(true)
    setScheduleMsg(null)
    setScheduleError(null)
    try {
      const result = await triggerScheduleNow(SCHEDULE_ID)
      if (result.success) {
        setScheduleMsg('Schedule triggered manually. Check logs for results.')
      } else {
        setScheduleError(result.error ?? 'Failed to trigger schedule')
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : 'Failed to trigger schedule')
    } finally {
      setTriggerLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Verification Schedule */}
      <Card className="border-border bg-card shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            Verification Schedule
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">The Verification Pipeline agent runs on a schedule to check decision health. Manage the schedule below.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {scheduleLoading && !scheduleData ? (
            <div className="flex items-center gap-3 py-4">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">Loading schedule information...</span>
            </div>
          ) : scheduleData ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Schedule</p>
                  <p className="text-sm font-medium text-foreground">{scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'N/A'}</p>
                  <p className="text-xs text-muted-foreground font-mono mt-1">{scheduleData.cron_expression ?? 'N/A'}</p>
                </div>
                <div className="p-4 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Status</p>
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${scheduleData.is_active ? 'bg-green-400' : 'bg-muted-foreground'}`} />
                    <p className="text-sm font-medium text-foreground">{scheduleData.is_active ? 'Active' : 'Paused'}</p>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-secondary/20 border border-border">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Next Run</p>
                  <p className="text-sm font-medium text-foreground">{scheduleData.next_run_time ? formatTimestamp(scheduleData.next_run_time) : 'N/A'}</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button onClick={handleToggleSchedule} disabled={toggleLoading} variant={scheduleData.is_active ? 'destructive' : 'default'} className={scheduleData.is_active ? '' : 'bg-primary text-primary-foreground hover:bg-primary/90'}>
                  {toggleLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : scheduleData.is_active ? <Pause className="w-4 h-4 mr-2" /> : <Play className="w-4 h-4 mr-2" />}
                  {scheduleData.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                </Button>
                <Button onClick={handleTriggerNow} disabled={triggerLoading} variant="outline" className="border-border text-foreground hover:bg-secondary/50">
                  {triggerLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RotateCcw className="w-4 h-4 mr-2" />}
                  Trigger Now
                </Button>
                <Button onClick={loadLogs} disabled={logsLoading} variant="outline" className="border-border text-foreground hover:bg-secondary/50">
                  {logsLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                  Refresh Logs
                </Button>
              </div>

              {scheduleMsg && <p className="text-sm text-green-400 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> {scheduleMsg}</p>}
              {scheduleError && <p className="text-sm text-destructive flex items-center gap-1"><XCircle className="w-4 h-4" /> {scheduleError}</p>}

              {/* Execution Logs */}
              <Separator />
              <div>
                <p className="text-sm font-semibold text-foreground mb-3">Run History</p>
                {logsLoading && logs.length === 0 ? (
                  <div className="flex items-center gap-2 py-3">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    <span className="text-xs text-muted-foreground">Loading logs...</span>
                  </div>
                ) : logs.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-3">No execution logs available yet.</p>
                ) : (
                  <ScrollArea className="h-[240px]">
                    <div className="space-y-2">
                      {logs.map((log) => (
                        <div key={log.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/20 border border-border">
                          <div className="flex items-center gap-3">
                            {log.success ? <CheckCircle2 className="w-4 h-4 text-green-400" /> : <XCircle className="w-4 h-4 text-destructive" />}
                            <div>
                              <p className="text-xs font-medium text-foreground">{log.success ? 'Success' : 'Failed'}</p>
                              <p className="text-xs text-muted-foreground">{log.executed_at ? formatTimestamp(log.executed_at) : 'N/A'}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-muted-foreground">Attempt {log.attempt}/{log.max_attempts}</p>
                            <p className="text-xs text-muted-foreground">Status: {log.response_status}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </div>
            </>
          ) : (
            <div className="py-4">
              {scheduleError && <p className="text-sm text-destructive flex items-center gap-1"><XCircle className="w-4 h-4" /> {scheduleError}</p>}
              <Button onClick={loadSchedule} variant="outline" className="mt-2 border-border text-foreground hover:bg-secondary/50">
                <RefreshCw className="w-4 h-4 mr-2" />
                Retry Loading
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cloud API Configuration */}
      <Card className="border-border bg-card shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Server className="w-5 h-5 text-primary" />
            Cloud API Configuration
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">Configure the cloud provider endpoint and authentication for server commands.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="cloud-endpoint" className="text-sm font-medium text-foreground">Endpoint URL</Label>
            <Input
              id="cloud-endpoint"
              placeholder="https://api.cloud.example.com/v1"
              value={cloudEndpoint}
              onChange={(e) => setCloudEndpoint(e.target.value)}
              className="mt-1 bg-secondary/30 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary font-mono text-sm"
            />
          </div>
          <div>
            <Label htmlFor="auth-token" className="text-sm font-medium text-foreground">Auth Token</Label>
            <Input
              id="auth-token"
              type="password"
              placeholder="Enter your API authentication token"
              value={authToken}
              onChange={(e) => setAuthToken(e.target.value)}
              className="mt-1 bg-secondary/30 border-border text-foreground placeholder:text-muted-foreground focus:ring-primary font-mono text-sm"
            />
          </div>
          <Button variant="outline" className="border-border text-foreground hover:bg-secondary/50">
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Save Configuration
          </Button>
        </CardContent>
      </Card>

      {/* Decision Thresholds */}
      <Card className="border-border bg-card shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            Decision Thresholds
          </CardTitle>
          <CardDescription className="text-muted-foreground text-sm">Set minimum confidence thresholds for automated decision approval.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <Label className="text-sm font-medium text-foreground">Minimum Confidence Score</Label>
              <Badge className="bg-primary/20 text-primary border-primary/30">{confidenceMin[0]}%</Badge>
            </div>
            <Slider
              value={confidenceMin}
              onValueChange={setConfidenceMin}
              min={0}
              max={100}
              step={5}
              className="w-full"
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-1">
              <span>0%</span>
              <span>50%</span>
              <span>100%</span>
            </div>
            <p className="text-xs text-muted-foreground mt-2">Decisions below this threshold will be flagged for manual review.</p>
          </div>
          <Button variant="outline" className="border-border text-foreground hover:bg-secondary/50">
            <CheckCircle2 className="w-4 h-4 mr-2" />
            Save Thresholds
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Error Boundary
// ---------------------------------------------------------------------------

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

export default function Page() {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('console')
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [showSample, setShowSample] = useState(false)

  // Persistent state
  const [decisions, setDecisions] = useState<DecisionEntry[]>([])
  const [commands, setCommands] = useState<CommandEntry[]>([])

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const storedDecisions = localStorage.getItem('decisionops_decisions')
      if (storedDecisions) {
        const parsed = JSON.parse(storedDecisions)
        if (Array.isArray(parsed)) setDecisions(parsed)
      }
      const storedCommands = localStorage.getItem('decisionops_commands')
      if (storedCommands) {
        const parsed = JSON.parse(storedCommands)
        if (Array.isArray(parsed)) setCommands(parsed)
      }
    } catch {
      // Silently handle parse errors
    }
  }, [])

  // Persist to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('decisionops_decisions', JSON.stringify(decisions))
    } catch {
      // Silently handle
    }
  }, [decisions])

  useEffect(() => {
    try {
      localStorage.setItem('decisionops_commands', JSON.stringify(commands))
    } catch {
      // Silently handle
    }
  }, [commands])

  const screenTitle: Record<ScreenId, string> = {
    console: 'Decision Console',
    server: 'Server Control',
    log: 'Decision Log',
    settings: 'Settings',
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <NavSidebar
          activeScreen={activeScreen}
          onNavigate={setActiveScreen}
          activeAgentId={activeAgentId}
        />

        {/* Main Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <div className="h-16 border-b border-border flex items-center justify-between px-6 flex-shrink-0" style={{ background: 'hsl(232 16% 16%)' }}>
            <div>
              <h2 className="text-lg font-bold tracking-tight">{screenTitle[activeScreen]}</h2>
            </div>
            <div className="flex items-center gap-3">
              <Label htmlFor="sample-toggle" className="text-sm text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch
                id="sample-toggle"
                checked={showSample}
                onCheckedChange={setShowSample}
              />
            </div>
          </div>

          {/* Screen Content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeScreen === 'console' && (
              <DecisionConsoleScreen
                decisions={decisions}
                setDecisions={setDecisions}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
                showSample={showSample}
              />
            )}
            {activeScreen === 'server' && (
              <ServerControlScreen
                commands={commands}
                setCommands={setCommands}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
                showSample={showSample}
              />
            )}
            {activeScreen === 'log' && (
              <DecisionLogScreen
                decisions={decisions}
                showSample={showSample}
              />
            )}
            {activeScreen === 'settings' && (
              <SettingsScreen />
            )}
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}
