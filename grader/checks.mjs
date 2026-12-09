/**
 * Server-side checks of real Splunk work. Each ticket that has a "lab check"
 * references one of these ids. The grader finds the learner's saved search by
 * name, re-runs its SPL over All time, and inspects the output.
 *
 * Yes, the expected entities are readable here. This is a free, open training
 * game that runs on the honour system: reading this file instead of doing the
 * search only cheats you.
 */
export const CHECKS = {
  'lab-ready': { type: 'lab-ready' },

  'd2-external-failures': {
    name: 'NSS - External Logon Failures',
    firstRowContainsAny: ['203.0.113.77'],
    noRowContains: ['10.10.2.30'],
    requireFields: ['IpAddress|src|src_ip', 'count'],
    redact: true,
  },

  'd3-encoded-powershell': {
    name: 'NSS - Encoded PowerShell',
    anyRowContainsAll: ['FIN-WS07'],
    maxRows: 20,
    redact: true,
  },

  'd4-failed-by-source': {
    name: 'NSS - Failed Logons by Source',
    firstRowContainsAny: ['10.10.2.30'],
    requireFields: ['count'],
    redact: true,
  },

  'd5-beacon-hunt': {
    name: 'NSS - Beacon Hunt',
    firstRowContainsAny: ['10.20.2.62', 'OPS-WS12'],
    maxRows: 50,
    redact: true,
  },

  'd6-office-shell-alert': {
    name: 'NSS - Office Spawning Shell',
    mustBeScheduled: true,
    mustTrack: true,
    anyRowContainsAll: ['FIN-WS07'],
    maxRows: 25,
    searchMustMatch: [
      ['WINWORD|EXCEL|POWERPNT|OUTLOOK|\\*\\.EXE|office', { ok: 'Search looks at Office parent processes', bad: 'Your search should key on Office applications as the ParentImage (WINWORD.EXE, EXCEL.EXE, ...).' }],
    ],
    redact: true,
  },
}
