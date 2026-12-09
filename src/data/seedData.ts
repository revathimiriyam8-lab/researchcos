import type { WorkspaceData } from '../types/research.ts';

export function createEmptyWorkspace(): WorkspaceData {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    projects: [],
    collections: [],
    papers: [],
    references: [],
    notes: [],
    experiments: [],
    datasets: [],
    activities: [],
  };
}

export function createSeedWorkspace(): WorkspaceData {
  return {
    version: 1,
    updatedAt: '2026-12-07T18:30:00.000Z',
    projects: [
      {
        id: 'proj-spindle',
        code: 'NS-2026-01',
        title: 'Sleep-Spindle Coupling & Declarative Consolidation',
        discipline: 'Cognitive Neuroscience',
        lead: 'Dr. Elena Lindqvist',
        institution: 'Center for Cortical Dynamics',
        description:
          'High-density 128-channel EEG investigation quantifying phase-amplitude coupling between slow oscillations (0.5–1.25 Hz) and fast centro-parietal sleep spindles (13–15 Hz) during overnight episodic memory consolidation.',
        objectives: [
          'Quantify slow-oscillation to fast-spindle phase locking value across 48 healthy adult participants.',
          'Evaluate whether closed-loop acoustic stimulation at the slow-wave up-state increases morning recall retention by at least 12%.',
          'Publish reproducible spectral decomposition scripts and anonymized epoch datasets.',
        ],
        stage: 'Analysis',
        status: 'Active',
        startDate: '2026-03-10',
        targetDate: '2027-02-28',
        milestones: [
          {
            id: 'ms-1',
            title: 'IRB Protocol & Acoustic Safety Calibration',
            stage: 'Experimental Design',
            dueDate: '2026-04-20',
            completed: true,
            completedAt: '2026-04-18',
          },
          {
            id: 'ms-2',
            title: 'Cohort N=48 Overnight Polysomnography Recording',
            stage: 'Data Collection',
            dueDate: '2026-10-15',
            completed: true,
            completedAt: '2026-10-12',
          },
          {
            id: 'ms-3',
            title: 'Artifact Rejection & Morlet Wavelet Phase-Locking Pipeline',
            stage: 'Analysis',
            dueDate: '2026-12-18',
            completed: false,
          },
          {
            id: 'ms-4',
            title: 'Manuscript Submission to Journal of Neuroscience',
            stage: 'Manuscript',
            dueDate: '2027-02-20',
            completed: false,
          },
        ],
        tasks: [
          {
            id: 'tsk-1',
            title: 'Verify ICA ocular artifact thresholds across subjects 34–48',
            assignee: 'Dr. Elena Lindqvist',
            priority: 'High',
            dueDate: '2026-12-12',
            completed: false,
          },
          {
            id: 'tsk-2',
            title: 'Run hierarchical linear mixed model on recall delta scores',
            assignee: 'M. Sato',
            priority: 'High',
            dueDate: '2026-12-16',
            completed: false,
          },
          {
            id: 'tsk-3',
            title: 'Audit electrode impedance logs for sham control sessions',
            assignee: 'R. Patel',
            priority: 'Medium',
            dueDate: '2026-11-28',
            completed: true,
          },
        ],
        createdAt: '2026-03-10T09:00:00.000Z',
        updatedAt: '2026-12-06T16:15:00.000Z',
      },
      {
        id: 'proj-catalyst',
        code: 'EC-2026-04',
        title: 'Copper-Bismuth Nanostructured CO₂ Electroreduction',
        discipline: 'Electrochemical Engineering',
        lead: 'Prof. Kenji Takahashi',
        institution: 'Institute for Sustainable Catalysis',
        description:
          'Synthesis and operando Raman characterization of bimetallic Cu-Bi gas-diffusion electrodes designed to maximize C₂⁺ Faradaic efficiency while suppressing hydrogen evolution at neutral pH.',
        objectives: [
          'Achieve >68% Faradaic efficiency toward ethylene and ethanol at -0.85 V vs. RHE.',
          'Demonstrate 120-hour structural stability under 200 mA/cm² current density.',
          'Map local interfacial pH gradients across varying Bi surface doping ratios (2% to 12%).',
        ],
        stage: 'Data Collection',
        status: 'Active',
        startDate: '2026-05-01',
        targetDate: '2027-04-30',
        milestones: [
          {
            id: 'ms-c1',
            title: 'Electrodeposition Synthesis Matrix (Bi 2%, 5%, 8%, 12%)',
            stage: 'Experimental Design',
            dueDate: '2026-07-05',
            completed: true,
            completedAt: '2026-07-03',
          },
          {
            id: 'ms-c2',
            title: 'Operando Raman Spectroscopy During CO₂ Flow Cell Runs',
            stage: 'Data Collection',
            dueDate: '2026-12-22',
            completed: false,
          },
          {
            id: 'ms-c3',
            title: '120-Hour Accelerated Durability Assay',
            stage: 'Data Collection',
