# Loom 1 — hiring team (5 minutes)
- 0:00–0:40: Show the brief and explain repetitive engineering questions and product selection. The goal is trustworthy structured data, not a generic PDF chatbot.
- 0:40–1:40: Show ingest.py and run `py ingest.py --input path/to/fde-datasheets.zip --output catalog.xlsx`. Explain geometry-based table extraction, wrapped rows, strict headers and numeric normalization. No LLM calls.
- 1:40–2:30: Open Products, Sources, Extraction audit and Coverage. Show 20 products, 466 table rows, 529 sourced values. Trace Orin NX Super TOPS to page 1. Explain blanks and mode distinctions.
- 2:30–3:20: Open ChatGPT with the workbook and agent prompt. Run the numeric filter and show its three matches. Explain why 40 W Super does not satisfy a 30 W limit.
- 3:20–4:20: Show missing Blox RAM, narrative-only IGX power, unknown lifecycle and incompatible temperature metrics. Explain layout fragility and what an LLM could propose in production. Do not claim universal accuracy.
- 4:20–5:00: Describe versioned ingestion, layout adapters, automated checks, exception review and approved publication. Close with reproducibility and field-level evidence.

# Loom 2 — simulated prospect call (5 minutes)
- 0:00–0:45: “Thanks for joining. Your applications engineers should be spending time on difficult design problems, not repeatedly searching datasheets. Today I'll show how your own product information can support customer self-service and your Sales team.”
- 0:45–1:30: Run query 1. Show base versus Super modes and the exact source page.
- 1:30–2:15: Run query 2. Explain memory and power tradeoffs without promising workload performance.
- 2:15–3:00: Run query 3. Show exact filtering and the three matches, including the Super-mode caveat.
- 3:00–4:00: Run query 4. Explain why Vecow fits the documented railway constraints, then highlight power-mode and camera compatibility checks.
- 4:00–4:30: Run query 5. Show the assistant refusing to guarantee delivery and routing to Sales.
- 4:30–5:00: “The difference is structured, product-specific answers with traceable evidence and explicit limits. We propose a pilot using your most common support questions, measuring verified answer accuracy, escalation rate and time saved.”

Record with your own voice, use the actual live agent, and verify all shared links in a signed-out browser. These are scripts, not recordings.
