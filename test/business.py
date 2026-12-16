"""Use only with a fresh local test server and an empty disposable database."""
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    a=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    a.on('pageerror',lambda e: errors.append(str(e)))
    a.on("dialog",lambda d:d.accept() if d.type=="confirm" else (print(d.message,flush=True),errors.append(d.message),d.dismiss()))
    a.set_default_timeout(6000)
    def click(t):a.get_by_role('button',name=t,exact=True).first.click()
    def fill(k,v):a.fill("dialog [name="+k+"]",v)
    def sync():a.wait_for_function("active&&!dirty&&!busy&&!posting")
    def check():assert a.evaluate("document.documentElement.scrollWidth<=innerWidth && (!document.querySelector('dialog').open || document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1)")
    a.goto('http://127.0.0.1:'+str(int(os.environ['CRM_PORT'])))
    a.wait_for_selector('text=Bitte melde dich erneut an.')
    a.fill("#pass",os.environ["APP_PASSWORD"]);a.click("#enter");sync()
    assert a.evaluate("db.contacts.length===0")
    a.evaluate("""()=>{
    db.contacts.push({firma:"Musterbetrieb",phase:"Gewonnen",cid:uuid(),city:"90402 Nürnberg",street:"Teststraße 1",email:"test@example.org",contracts:JSON.stringify([{state:"Laufend",title:"Wartung",start:plusDays(today(),-40),fee:"40",billId:"t"}])})
    save();render()
    }""")
    sync()
    for name in ['Dashboard','Vertrieb','Assistent','Projekte','Finanzen']:
        click(name);check()
    click("Rechnung erstellen");check()
    fill("iban","DE02120300000000202051");fill("reference","TEST")
    with a.expect_download() as dl:click("Vorschau als PDF")
    sync()
    a.check('dialog [name=checked]');click("Rechnung festschreiben");sync()
    assert a.evaluate("ledger.bills.length===1 && ledger.bills[0].gross===4760 && !billable(db,ledger,today()).length")
    assert a.evaluate("""async()=>{
    try{await api('finance',{op:'issue',key:ledger.bills[0].key,rev:ledgerRev,revision});return false}catch(e){return e.code===409}
    }""")
    for title in ['PDF ↓','ZUGFeRD ↓','XRechnung XML ↓']:
        with a.expect_download() as dl:click(title)
        assert dl.value.path().stat().st_size>1000
        sync()
    click("Zahlung erfassen");fill("amount","10");click("Speichern");sync()
    assert a.evaluate("balanceDue(ledger.bills[0])===3760")
    click("Schließen");click("＋ Ausgabe");fill("title","Domain");fill("amount","11.90")
    a.select_option("dialog [name=rate]","19");click("Speichern");sync()
    assert a.evaluate("ledger.costs[0].tax===190")
    click("Projekte");click("＋ Projekt");fill("title","Website");click("Speichern");sync()
    click("Checkliste");a.locator("dialog input[type=checkbox]").first.check();click("Stand speichern");sync()
    click("Zeit erfassen");fill("text","Änderung");fill("rate","30");click("Speichern");sync()
    click("Monatsbericht");check();assert "15,00" in a.inner_text("dialog")
    click("Schließen");click("Website prüfen");fill("site","example.org");click("Speichern");sync()
    a.reload();sync()
    assert a.evaluate("projectList()[0].done.length===1 && balanceDue(ledger.bills[0])===3760 && db.contacts[0].site==='example.org'")
    assert not errors,errors
    print("Business OK")
