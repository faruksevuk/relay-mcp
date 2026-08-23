<!-- updatedAt: 2026-08-23T18:40:01.258Z -->
1) Feedback: UI '+ Yeni Gorev' veya add_task/portal -> task(new)
2) Planlama: next_action(action=plan) -> submit_plan(sections) -> draft
   - Reddet(sebep) -> rejected -> ajan okur -> submit_plan(supersedesPlanId) -> yeni draft
3) Onay: insan approve -> approved (REST in_progress'a gecemez)
4) Uygulama: claim_task -> in_progress -> kod -> report_result -> done|failed (done ise task done)
Zamanlayici: schedules config.json; iki dalga (planner->apply); paralel, proje basina 1 worker
Tetikleyici: triggers.feedbackAdded aciksa createTask 5sn icin cycle baslatir