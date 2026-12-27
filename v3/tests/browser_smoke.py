from playwright.sync_api import sync_playwright
import json, os, time
with sync_playwright() as pw:
    options={"args":["--no-sandbox"]}
    if os.environ.get("CHROMIUM_PATH"):
        options["executable_path"]=os.environ["CHROMIUM_PATH"]
    b=pw.chromium.launch(**options)
    ctx=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    p=ctx.new_page()
    errors=[]
    p.on("pageerror",lambda err: errors.append(str(err)))
    p.on("dialog",lambda d:d.accept())
    p.goto("http://localhost:8765/v3/")
    p.get_by_role("heading",name="Train today").wait_for()
    old={"version":2,"sessions":{"0-0":{"notes":"Original history preserved"}}}
    p.evaluate("(v)=>{localStorage.removeItem('climb-training-v3');localStorage.setItem('climb-training-v2',JSON.stringify(v));}",old)
    p.reload()
    assert p.evaluate("JSON.parse(localStorage.getItem('climb-training-v3')).legacy.v2.sessions['0-0'].notes")=="Original history preserved"
    p.get_by_role("button",name="Settings",exact=True).click()
    p.get_by_label("Climbing experience").select_option("intermediate")
    p.get_by_role("button",name="Save profile").click()
    p.get_by_role("button",name="My gym",exact=True).click()
    p.get_by_label("Comfortable level").select_option("Pink")
    p.get_by_label("Working level").select_option("Red")
    p.get_by_label("Project level").select_option("Brown")
    p.get_by_label("Long-term goal grade (optional)").select_option("Brown")
    p.get_by_label("Pull-up bar with safe access").check()
    p.get_by_label("Stable box / step").check()
    p.get_by_role("button",name="Save gym",exact=True).click()
    # Calendar views, per-day override, read-only preview, schedule persistence, handoff.
    p.get_by_role("button",name="Plan",exact=True).click()
    p.get_by_role("heading",name="Training plan",exact=True).wait_for()
    p.get_by_role("heading",name="Four-week review",exact=True).wait_for()
    p.get_by_text("View review evidence",exact=True).click()
    p.get_by_text("Current block · unfamiliar problems",exact=True).wait_for()
    p.get_by_role("button",name="Month",exact=True).click()
    assert p.locator(".month-day").count()>=28
    p.get_by_role("button",name="12 weeks",exact=True).click()
    assert p.locator(".cycle-week").count()==12
    p.get_by_role("heading",name="Reduced load",exact=True).wait_for()
    p.get_by_role("button",name="Week",exact=True).click()
    p.get_by_role("button",name="Today",exact=True).click()
    p.get_by_role("button",name="Edit session",exact=True).or_(p.get_by_role("button",name="Add session",exact=True)).click()
    p.locator("#planDetail").get_by_label("Session focus").select_option("limit")
    p.locator("#planDetail").get_by_label("Available minutes").fill("45")
    p.get_by_role("button",name="Save this date").click()
    p.get_by_role("button",name="Preview exercises").click()
    p.get_by_text("Red bouldering",exact=True).wait_for()
    assert p.evaluate("JSON.parse(localStorage.getItem('climb-training-v3')).sessions.length")==0
    p.reload()
    p.get_by_role("button",name="Plan",exact=True).click()
    p.get_by_text("45 min available",exact=False).wait_for()
    p.get_by_role("button",name="Review with today’s readiness").click()
    assert p.get_by_label("Available minutes").input_value()=="45"
    p.get_by_label("Available minutes").fill("45")
    p.get_by_label("Session focus").select_option("limit")
    p.get_by_role("button",name="Review today’s session").click()
    assert p.get_by_text("45 min available",exact=False).count()==1
    assert p.get_by_text("Red bouldering",exact=True).count()==1
    p.get_by_role("button",name="Start session",exact=True).click()
    p.get_by_role("heading",name="Warm-up",exact=True).wait_for()
    # Verify forward navigation and warm-up gate. No early hard climbing.
    p.get_by_text("Session overview · choose exercise",exact=True).click()
    p.get_by_role("button",name="Red bouldering",exact=True).click()
    p.get_by_text("Complete the warm-up first",exact=False).wait_for()
    p.get_by_role("button",name="Go to warm-up").click()
    p.get_by_role("heading",name="Warm-up",exact=True).wait_for()
    # Simulate passage of the warm-up timer by storing completed elapsed time.
    assert p.get_by_role("heading",name="Brisk walk or march · 02:00").count()==1
    assert p.locator(".exercise-instructions li").count()>=2
    warm_steps=p.evaluate("JSON.parse(localStorage.getItem('climb-training-v3')).sessions.find(x=>!x.ended).tasks[0].steps")
    assert sum(z["sec"] for z in warm_steps)==720
    assert [z["sec"] for z in warm_steps if z["kind"]=="rest"]==[90,90]
    for z in warm_steps:
        if z["unit"]=="attempt":
            # Finish the attempt without waiting out its maximum duration; rest starts immediately.
            p.get_by_role("button",name="Attempt finished",exact=True).click()
            if z["title"].startswith("Warm-up boulder") and not z["title"].startswith("Warm-up boulder 3"):
                p.get_by_role("heading",name="Rest",exact=True).wait_for()
                assert p.evaluate("JSON.parse(localStorage.getItem('climb-training-v3')).sessions.find(x=>!x.ended).tasks[0].clock.duration")==90
            continue
        p.evaluate("""()=>{let s=JSON.parse(localStorage.getItem('climb-training-v3'));let x=s.sessions.find(x=>x.id===s.active);x.tasks[0].clock.acc=x.tasks[0].clock.duration;x.tasks[0].clock.started=0;localStorage.setItem('climb-training-v3',JSON.stringify(s));}""")
        p.reload()
        p.get_by_role("button",name="Rest finished" if z["kind"]=="rest" else "Step finished",exact=True).click()
    p.get_by_text("Session overview · choose exercise",exact=True).click()
    p.get_by_role("button",name="Red bouldering",exact=True).click()
    p.get_by_role("heading",name="Rest before Red bouldering").wait_for()
    p.get_by_role("button",name="+30 sec",exact=True).click()
    p.get_by_role("button",name="Rest finished").click()
    p.get_by_role("heading",name="Red bouldering",exact=True).wait_for()
    assert p.get_by_text("Attempt 1 of 3",exact=False).count()==1
    p.get_by_label("Attempt result").select_option("partial")
    p.get_by_label("Grade (optional)").select_option("Red")
    p.get_by_label("Problem identifier",exact=True).fill("new red wall test")
    p.get_by_label("Familiarity").select_option("new")
    p.get_by_label("Wall style").select_option("vertical")
    p.get_by_label("What limited this attempt?").select_option("feet")
    p.get_by_role("button",name="Save attempt").click()
    p.get_by_role("heading",name="Rest",exact=True).wait_for()
    p.reload()
    p.get_by_role("heading",name="Rest",exact=True).wait_for()
    p.get_by_role("button",name="Restart this exercise",exact=True).click()
    assert p.evaluate("JSON.parse(localStorage.getItem('climb-training-v3')).sessions[0].tasks.find(t=>t.variant==='limit').archive[0].logs[0].outcome")=="partial"
    assert p.evaluate("JSON.parse(localStorage.getItem('climb-training-v2')).sessions['0-0'].notes")=="Original history preserved"
    p.get_by_role("button",name="End session now").click()
    p.get_by_role("heading",name="Train today").wait_for()
    p.get_by_role("button",name="Progress",exact=True).click()
    p.get_by_role("heading",name="Climbing development").wait_for()
    p.get_by_role("heading",name="Four-week review",exact=True).wait_for()
    p.get_by_role("heading",name="Repeatable assessments",exact=True).wait_for()
    p.get_by_role("button",name="Set up an assessment",exact=True).click()
    p.get_by_label("Assessment",exact=True).select_option("fixed")
    p.get_by_label("Grade",exact=True).select_option("Red")
    p.get_by_label("Wall style",exact=True).select_option("vertical")
    for i in range(1,4):
        p.get_by_label(f"Boulder {i} identifier (wall / hold or board problem ID)",exact=True).fill(f"test wall {i}")
    p.get_by_label("Repeatable setup / reset reference",exact=True).fill("test setup version 1")
    p.get_by_role("button",name="Save setup",exact=True).click()
    p.get_by_label("Readiness",exact=True).select_option("normal")
    p.get_by_label("The exact saved setup is available and unchanged",exact=True).check()
    p.get_by_role("button",name="Review assessment session",exact=True).click()
    p.get_by_text("Recent demanding climbing or poor recovery was recorded.",exact=False).wait_for()
    p.get_by_role("button",name="Back to assessments",exact=True).click()
    p.get_by_text("All logged attempts by gym and grade",exact=True).click()
    p.get_by_text("0/1 completed",exact=True).wait_for()
    assert p.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    # Check SW installed and offline shell.
    p.wait_for_function("navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL.includes('/v3/sw.js')",timeout=10000)
    ctx.set_offline(True)
    p.reload()
    p.get_by_role("heading",name="Train today").wait_for()
    assert not errors, errors
    print("Mobile browser: settings, gym calibration, calendar views, date override, forecast, plan handoff, 45-min plan, warm-up gate, rest/timer reload, attempt logging, restart archive, legacy preservation, progress, offline reload passed")
    ctx.close();b.close()
