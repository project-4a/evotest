# Production-Ready UI/UX Design Instructions
## Build Real Software. Not an AI-Generated Dashboard.

Your task is to design and implement a professional, production-ready interface for this multi-agent AI software testing platform.

The UI must look and behave like a serious developer tool that could be shipped to real software teams. It must not look like a generic AI SaaS landing page, a template dashboard, or an experimental college project.

**The objective is usability, clarity, consistency, and functionality — not visual decoration.**

---

## 1. Core Design Philosophy

Follow these principles throughout the application:

- Design for developers who work with code, repositories, testing reports, and debugging tools.
- Prioritise information hierarchy and usability over decorative visuals.
- Make complex testing results easy to understand.
- Keep the interface predictable and consistent.
- Use space intentionally. Avoid both overcrowding and excessive empty space.
- Every component must have a clear purpose.
- Make important information immediately visible.
- Ensure the interface remains usable when projects contain hundreds of files and testing produces hundreds of findings.
- Design for real-world usage, not just attractive screenshots.

The application should feel like a mature developer product, not an AI chatbot wrapped in a dashboard.

## 2. Strictly Avoid AI Slop

Do not use the following design patterns:

- Generic purple, pink, and blue gradient backgrounds.
- Glowing buttons, glowing borders, or excessive neon effects.
- Glassmorphism everywhere.
- Random floating circles, blobs, or decorative shapes.
- Excessive rounded cards.
- Huge hero sections inside the actual application.
- Unnecessary animations and transitions.
- Random icons used merely for decoration.
- Excessive emojis.
- Giant headings that waste screen space.
- Every section being placed inside a separate card.
- Fake terminal windows containing meaningless code.
- Fake charts and statistics that do not represent actual application data.
- Generic AI-generated copy such as "Unlock the power of intelligent testing."
- Excessive shadows and visual effects.
- Inconsistent spacing, typography, and button styles.

Do not copy the appearance of a generic AI dashboard template.

## 3. Visual Direction

Use a restrained, professional visual system.

### Colour system

Choose a consistent colour palette appropriate for a developer-focused application.

Recommended direction:

- Neutral background colours.
- High-contrast primary text.
- Muted secondary text.
- One restrained primary accent colour.
- Green for successful operations.
- Red for critical errors and security vulnerabilities.
- Amber for warnings.
- Blue for informational states.

Use colours to communicate meaning, not decoration.

Maintain sufficient contrast for accessibility.

### Typography

Use a professional, readable font system.

Recommended approach:

- Inter or a similarly readable sans-serif font for the interface.
- Monospace typography for code, file paths, line numbers, and technical identifiers.
- Clear distinctions between page titles, section headings, labels, and body text.
- Consistent font sizes and line heights.

Avoid oversized typography and unnecessary font variations.

### Spacing and layout

- Establish a consistent spacing scale.
- Align components precisely.
- Use whitespace to separate logical sections.
- Avoid unnecessary containers.
- Keep important information visible without excessive scrolling.
- Make tables and code panels comfortable to read.

### Components

Use consistent design tokens for:

- Buttons.
- Inputs.
- Dropdowns.
- Tabs.
- Dialogs.
- Tables.
- Badges.
- Tooltips.
- Notifications.
- Sidebars.
- Navigation.
- Code blocks.
- Empty states.
- Loading states.

Do not create a different visual style for every page.

---

## 4. Application Layout

Build the interface around the actual workflow of a software developer.

### Main application shell

Use a professional application layout containing:

**Sidebar**
- Overview
- Projects
- Testing Runs
- Findings
- Security
- Code Optimisation
- Functional QA
- Memory and History
- Settings

The sidebar should be compact, clearly organised, and easy to navigate.

**Top navigation**
- Current project.
- Current branch or repository where applicable.
- Testing status.
- Notifications.
- User profile and settings.

**Main workspace**
- Display the actual content of the selected section.
- Avoid unnecessary dashboard cards.
- Use tables, panels, split views, and technical layouts where appropriate.

The application must work well at common laptop and desktop resolutions.

---

## 5. Design Every Major Module Properly

### A. Project Import and Code Analysis

Create a clean project onboarding experience.

Support:
- Drag-and-drop source-code upload.
- ZIP file upload.
- GitHub repository connection.
- Repository and branch selection.
- Project configuration.
- Analysis progress.

Show:
- Project name.
- Repository information.
- Programming languages detected.
- File count.
- Project structure.
- Analysis status.
- Any configuration errors.

Do not make the upload page look like a generic landing page.

### B. Testing Workspace

This is one of the most important screens.

Show the three specialised agents:

1. Functional QA Agent.
2. Security Agent.
3. Green Computing Agent.

For each agent, display:
- Current status.
- Testing progress.
- Current activity.
- Number of findings.
- Completion state.
- Errors, if any.

Make it clear whether an agent is:
- Waiting.
- Running.
- Completed.
- Failed.
- Requires attention.

The central orchestrator should have its own visible status, showing coordination, verification, and result consolidation.

Do not simulate live activity with fake progress. Connect progress indicators to actual backend events.

### C. Findings and Results

Design findings as a structured developer investigation interface.

Each finding should include:

- Finding title.
- Severity.
- Responsible agent.
- Affected file.
- Exact line number or range.
- Explanation.
- Evidence.
- Reproduction steps where applicable.
- Suggested correction.
- Confidence or verification status.

Use severity levels consistently:

- Critical.
- High.
- Medium.
- Low.
- Informational.

Provide filtering and sorting by:
- Severity.
- Agent.
- File.
- Status.
- Finding category.

Developers should be able to search findings and navigate directly to the relevant source code.

Do not hide important technical information behind decorative cards.

### D. Code Inspection Interface

Build a proper code inspection experience.

Use a split-panel layout:

**Left panel**
- Project file explorer.
- Directory hierarchy.
- File search.

**Centre panel**
- Source-code viewer.
- Syntax highlighting.
- Line numbers.
- Highlighted problematic lines.

**Right panel**
- Finding explanation.
- Severity.
- Proposed correction.
- Agent information.
- Actions.

The code viewer must support long files and should not break when displaying large code blocks.

### E. Code Fix Approval

This feature must be particularly clear because developers retain control over all modifications.

For every proposed change, show:

- Original code.
- Proposed code.
- Side-by-side or unified diff.
- Reason for the change.
- Agent responsible.
- Expected impact.
- Related findings.

Provide explicit actions:

- Approve.
- Reject.
- Edit before applying.
- Approve selected changes, where supported.

Never apply code modifications automatically without developer approval.

After approval, show:
- Application status.
- Files modified.
- Validation results.
- Whether the change passed retesting.

Make the difference between a proposed patch and an applied patch visually obvious.

### F. Dual Memory Interface

Provide a dedicated memory and history section.

Separate the two memory systems clearly:

**Short-Term Memory**
- Current project context.
- Retrieved code sections.
- Relevant documentation.
- Current testing information.
- RAG retrieval activity.

**Long-Term Memory**
- Previous testing experiences.
- Historical test cases.
- Successful and unsuccessful fixes.
- Previous outcomes.
- Learned testing strategies.
- Feedback and reward information used by the learning mechanism.

Display historical information in a searchable, understandable format.

Do not claim that simple historical storage or similarity search is reinforcement learning. Show learning activity only when actual feedback, reward, and learning updates are implemented.

### G. Reports

Provide a professional report interface containing:

- Overall testing summary.
- Findings by severity.
- Findings by agent.
- Security results.
- Functional QA results.
- Green computing results.
- Approved fixes.
- Pending fixes.
- Retesting results.

Allow users to export reports where implemented.

Do not use decorative charts that communicate no meaningful information.

---

## 6. Interaction and Usability Standards

Every interactive element must work.

Implement:

- Functional navigation.
- Search.
- Filtering.
- Sorting.
- Dropdowns.
- Dialogs.
- Form validation.
- File uploads.
- Loading indicators.
- Error messages.
- Confirmation dialogs.
- Success notifications.
- Empty states.
- Retry actions.
- Keyboard accessibility.

Never leave buttons that look functional but do nothing.

If a feature is not implemented, make that state clear instead of pretending it works.

Use confirmation dialogs for destructive actions.

Provide useful error messages instead of generic "Something went wrong" messages.

Do not rely exclusively on colour to communicate status.

---

## 7. Realistic Application States

Design and implement all important states, not just the ideal successful state.

For every major feature, consider:

- Initial state.
- Loading state.
- Success state.
- Empty state.
- Error state.
- Partial completion.
- Network failure.
- Permission failure.
- Invalid input.
- Cancelled operation.

For example, a testing run must handle the possibility that:
- One agent finishes while another fails.
- The orchestrator detects conflicting findings.
- The repository cannot be accessed.
- A test process times out.
- A proposed patch fails validation.
- The developer rejects a proposed fix.

The UI must communicate these conditions clearly.

---

## 8. Responsive Design and Accessibility

The primary target is desktop and laptop usage because this is a developer tool.

However:
- Support smaller laptop screens.
- Avoid horizontal overflow.
- Make tables usable on narrower screens.
- Ensure dialogs fit within the viewport.
- Keep navigation usable at different resolutions.

Follow accessibility best practices:

- Keyboard navigation.
- Visible focus states.
- Semantic HTML.
- Accessible form labels.
- Sufficient colour contrast.
- Screen-reader-friendly status messages.
- Appropriate button and input labels.

---

## 9. Technical Implementation Rules

Before implementing the UI:

1. Inspect the existing repository.
2. Identify the existing frontend framework and architecture.
3. Inspect existing components and styling conventions.
4. Identify existing backend APIs.
5. Understand which features are already functional.
6. Preserve working functionality.
7. Plan the design system before building individual screens.

Do not rewrite the entire frontend unnecessarily.

Build reusable components instead of duplicating code.

Maintain:
- Consistent component architecture.
- Reusable design tokens.
- Clean state management.
- Proper API integration.
- Error handling.
- Type safety where supported.
- Maintainable CSS.
- Clear separation between UI and business logic.

Do not hardcode fake testing results into production components.

Use mock data only for clearly identified development or demonstration states.

Never expose external AI API keys in frontend code.

---

## 10. Performance Requirements

The interface must remain responsive when handling:

- Large repositories.
- Large file trees.
- Long testing reports.
- Hundreds of findings.
- Large code files.
- Multiple testing runs.
- Real-time testing updates.

Use pagination, virtualisation, lazy loading, or other appropriate techniques when necessary.

Avoid unnecessary frontend dependencies.

Avoid excessive rendering and expensive UI operations.

Do not sacrifice application performance for animations.

---

## 11. Final Quality Gate — Before Calling the UI Finished

Do not consider the interface complete until the following checks pass.

### Visual quality
- Does it look like a real developer product?
- Is the visual hierarchy clear?
- Are typography and spacing consistent?
- Is the interface free from generic AI-dashboard aesthetics?
- Are important technical details easy to find?

### Functional quality
- Does every visible button work?
- Does navigation work?
- Are forms validated?
- Are loading and error states handled?
- Are backend responses displayed correctly?
- Are proposed fixes clearly separated from applied fixes?

### Technical quality
- Does the frontend build successfully?
- Are there console errors?
- Are there broken routes?
- Are there layout overflows?
- Does the UI handle empty and large datasets?
- Does the application preserve existing functionality?

### Final instruction

Do not optimise for screenshots. Optimise for the experience of a developer using this application every day.

Do not add visual elements simply because they make the interface look more impressive.

Every screen must solve a real user problem. Every interaction must have a purpose. Every displayed result must come from real application data or be explicitly identified as demonstration data.

**Build a polished, technically credible, production-ready developer tool. Not an AI-generated UI template.**
