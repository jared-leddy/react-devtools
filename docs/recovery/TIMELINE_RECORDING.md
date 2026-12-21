# Timeline recording (R24)

What the page backend records, and what it deliberately does not.

- **Source of events.** One `Commit` event per React commit, recorded when the
  renderer reports `lifecycle === 'committed'`. The post-commit callback
  (`updated`) and the initial sync (`added`) add nothing, so a commit is never
  counted twice. Unmounting a root adds a `Root unmounted` event.
- **Layer.** A single `react-commits` layer ("React commits", `#58c4dc`).
  There are no Mouse, Keyboard or component-event layers. Those are not
  fabricated to match Vue's labels.
- **Time.** `Date.now()` when the page observes the commit.
- **Duration.** `data.renderDurationMs` is present only when React reports a
  finite `actualDuration` above zero for the root (rounded to 2 decimals).
  Otherwise the field is absent.
- **Recording.** On by default. `setTimelineRecording(false)` pauses it; events
  that arrive while paused are ignored, not queued. `clearTimeline()` empties
  the list and the dropped counter.
- **Retention.** The page keeps the newest 2000 events
  (`TIMELINE_EVENT_LIMIT`) and counts what it discards in `timelineDropped`.
  The session projects the newest 200 to the panel.
- **Controls.** Pause, resume and clear use the `execute` capability through
  `callPageAction`. No new capability exists. Both are on the panel RPC
  allowlist.
