"""Real mobile-browser follow-up; run against local v3 HTTP server on port 8765."""
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    options = {"args": ["--no-sandbox"]}
    if os.environ.get("CHROMIUM_PATH"):
        options["executable_path"] = os.environ["CHROMIUM_PATH"]
    browser = pw.chromium.launch(**options)
    ctx = browser.new_context(viewport={"width":390,"height":844}, is_mobile=True,
                              has_touch=True, timezone_id="Asia/Seoul")
    page = ctx.new_page()
    page_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto("http://localhost:8765/v3/?plan=red-brown")
    page.get_by_role("heading", name="Train today").wait_for()
    # Synthetic local profile, never a real user's records.
    page.evaluate("""() => {
      const C=window.ClimbEngine,s=C.blank();
      Object.assign(s.profile,{experience:'intermediate',fingerEligible:true,fingerConditioning:true});
      Object.assign(s.gyms[0],{comfort:'Pink',working:'Red',project:'Brown',bridge:false,
        equipment:['wall','floor','bar','box','overhang','hangboard']});
      s.schedule.start=C.localDate();localStorage.setItem(C.KEY,JSON.stringify(s));
    }""")
    page.reload()
    page.get_by_role("button", name="Apply Red to Brown plan", exact=True).click()
    assert page.evaluate("""() => {const s=JSON.parse(localStorage.getItem('climb-training-v3')),g=s.gyms[0];return g.bridge&&g.comfort==='Red'&&g.working==='Red'&&g.project==='Brown'&&s.sessions.length===0;}""")
    page.get_by_role("button", name="Progress", exact=True).click()
    page.get_by_role("heading", name="Training balance", exact=True).wait_for()
    page.get_by_text("Dedicated finger strength", exact=True).wait_for()
    page.get_by_text("Brown project practice", exact=True).wait_for()
    page.get_by_role("button", name="Train", exact=True).click()
    page.get_by_label("Available minutes").fill("120")
    page.get_by_label("Session focus").select_option("limit")
    page.get_by_role("button", name="Review today’s session").click()
    page.get_by_text("Prepare your fingers", exact=True).wait_for()
    page.get_by_text("Supported finger strength", exact=True).wait_for()
    page.get_by_text("Brown project links", exact=True).wait_for()
    project_preview = page.locator(".exercise-preview").filter(has_text="Brown project links")
    project_preview.get_by_text("See sets and rests", exact=True).click()
    assert project_preview.get_by_text("04:00", exact=True).count()==2
    assert page.locator(".exercise-preview").last.get_by_text("Finger & forearm cool-down", exact=True).count()==1
    # Exercise preview contains an actual separate rest instruction.
    prep_preview = page.locator(".exercise-preview").filter(has_text="Prepare your fingers")
    prep_preview.get_by_text("See sets and rests", exact=True).click()
    prep_preview.get_by_text("00:45", exact=True).wait_for()
    page.get_by_role("button", name="Start session", exact=True).click()
    # Synthetic elapsed time and warm-up completion for the test only.
    page.evaluate("""() => {
      const s=JSON.parse(localStorage.getItem('climb-training-v3')),x=s.sessions.find(x=>x.id===s.active);
      x.tasks[0].status='done';
      x.tasks[0].at=x.tasks[0].steps.length;
      x.selected=x.tasks.findIndex(t=>t.variant==='finger-prep');
      x.transition=null;
      localStorage.setItem('climb-training-v3',JSON.stringify(s));
    }""")
    page.reload()
    page.get_by_role("heading", name="Prepare your fingers", exact=True).wait_for()
    page.get_by_text("Finish or intentionally skip the earlier exercises", exact=False).wait_for()
    # The simulated project has ended; do not create real user records.
    page.evaluate("""() => {
      const s=JSON.parse(localStorage.getItem('climb-training-v3')),x=s.sessions.find(x=>x.id===s.active);
      for(const t of x.tasks.slice(0,x.selected)){t.status='done';t.at=t.steps.length;}
      localStorage.setItem('climb-training-v3',JSON.stringify(s));
    }""")
    page.reload()
    page.get_by_role("button", name="Grip feels normal and pain-free", exact=True).click()
    def end_timer():
        page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('climb-training-v3')),x=s.sessions.find(x=>x.id===s.active);
          const c=x.transition?.clock||x.tasks[x.selected].clock;
          c.acc=c.duration;c.started=0;
          localStorage.setItem('climb-training-v3',JSON.stringify(s));
        }""")
        page.reload()
    end_timer()
    page.get_by_role("button", name="Step finished", exact=True).click()
    end_timer()
    page.get_by_role("button", name="Rest finished", exact=True).click()
    end_timer()
    page.get_by_role("button", name="Step finished", exact=True).click()
    end_timer()
    page.get_by_role("button", name="Rest finished", exact=True).click()
    page.get_by_role("heading", name="Supported finger strength", exact=True).wait_for()
    end_timer()
    page.get_by_label("Actual seconds").fill("7")
    page.get_by_label("Effort during this hold (0–10)").select_option("6")
    page.get_by_role("button", name="Save set", exact=True).click()
    assert page.evaluate("""() => {const s=JSON.parse(localStorage.getItem('climb-training-v3'));
      const t=s.sessions.find(x=>x.id===s.active).tasks.find(t=>t.variant==='finger');
      return t.steps[t.at].kind==='rest'&&t.steps[t.at].sec===180&&t.logs[0].effort===6;}""")
    end_timer()
    page.get_by_role("button", name="Rest finished", exact=True).click()
    end_timer()
    page.get_by_label("Actual seconds").fill("7")
    page.get_by_label("Effort during this hold (0–10)").select_option("8")
    page.get_by_role("button",name="Save set",exact=True).click()
    assert page.evaluate("""() => {const s=JSON.parse(localStorage.getItem('climb-training-v3'));
      const x=s.sessions.find(x=>x.id===s.active);
      return x.fingerLoadConcern===true&&x.tasks.find(t=>t.variant==='finger').summary.outcome==='reduce';}""")
    # After a reduced hold, the unloaded cooldown remains available.
    end_timer()
    page.get_by_role("button", name="Rest finished", exact=True).click()
    page.get_by_role("heading", name="Finger & forearm cool-down", exact=True).wait_for()
    for move in ["Gentle hand opens and closes", "Gentle tendon glides", "Relaxed wrist circles"]:
        page.get_by_role("heading", name=move+" · 00:30", exact=True).wait_for()
        end_timer()
        page.get_by_role("button", name="Step finished", exact=True).click()
    page.get_by_role("heading", name="Session complete", exact=True).wait_for()
    assert not page_errors, page_errors
    browser.close()
print("Adaptive mobile smoke passed.")
