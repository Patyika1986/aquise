"""Run against empty isolated local server, no external email or notifications."""
import os,subprocess
from playwright.sync_api import sync_playwright
base="http://127.0.0.1:"+str(int(os.environ["CRM_PORT"]))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"])
    a=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    a.on("pageerror",lambda e:print(e,flush=True) or errors.append(e))
    a.on("dialog",lambda d:d.accept() if d.type=="confirm" else (print(d.message,flush=True),errors.append(d.message),d.dismiss()))
    a.set_default_timeout(5000)
    def click(t):a.get_by_text(t,exact=True).first.click()
    def fill(k,v):a.fill("dialog [name="+k+"]",v)
    def sync():a.wait_for_selector("text=Synchronisiert")
    def check():assert a.evaluate("document.documentElement.scrollWidth<=innerWidth && (!document.querySelector('dialog').open || document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1)")
    a.goto(base)
    a.wait_for_selector('text=Bitte melde dich erneut an.')
    a.fill("#pass",os.environ["APP_PASSWORD"]);a.click("#enter");sync()
    def btn(name):a.locator('dialog[open]').get_by_role('button',name=name,exact=True).first.click()
    def nav(name):a.locator('nav').get_by_role('button',name=name,exact=True).click()
    nav('Kontakte')
    for company in ['Testprojekt A','Müller & Söhne GmbH']:
        click('＋ Kontakt anlegen')
        for k,v in dict(firma=company,person="Béla Nagy",street="Testweg 1",city="90402 Nürnberg",email=("a" if company.endswith("A") else "b")+"@example.org").items():fill(k,v)
        btn("Speichern");sync()
    a.click('#continueHere button.primary')
    btn('＋ Angebot')
    for k,v in dict(title="Website mit Testseite",scope="Startseite umsetzen",setup="200",monthly="40",months="24").items():fill(k,v)
    fill("number","A-TEST-1")
    btn('Angebot speichern');sync()
    assert 'Müller' in a.inner_text('dialog')
    btn('＋ Angebot');fill("title","Andere Leistung");fill("scope","Beispiel");fill("setup","500");fill("number","A-TEST-2");btn("Angebot speichern");sync()
    a.locator('#offer-0').get_by_text('E-Mail zum Angebot').click()
    assert 'A-TEST-1' in a.input_value('[name=subject]')
    a.keyboard.press('Escape')
    a.locator('#offer-0').get_by_text('Vertrag erstellen').click();check()
    assert "Testweg" in a.input_value("dialog [name=client]")
    assert a.input_value("dialog [name=signer]")=="Béla Nagy"
    fill("start","2028-01-01")
    btn('Weiter');check()
    fill("plan","Abnahme der Startseite auf PC und Mobilgerät. Übergabe der Projektdateien.")
    btn("Weiter");check()
    a.check("dialog [name=verified]");btn("Entwurf speichern");sync()
    assert a.evaluate("!items(db.contacts[0],'contracts').length && !running(items(db.contacts[1],'contracts')[0],today())")
    check()
    with a.expect_download(timeout=13000) as f:btn("Entwurfs-PDF ↓")
    draft=subprocess.check_output(["pdftotext",str(f.value.path()),"-"]).decode()
    assert "VERTRAGSENTWURF" in draft
    btn("Zur Unterschrift freigeben");sync()
    btn("Zur Kundenakte");btn("Schließen")
    nav('Dashboard');a.click('text=Offene Verträge · 1')
    a.locator('#contractQueue button').last.click()
    with a.expect_download(timeout=13000) as final:btn("Vertrags-PDF ↓")
    if os.getenv("PDF_CHECK"):final.value.save_as(os.environ["PDF_CHECK"])
    text=subprocess.check_output(["pdftotext",str(final.value.path()),"-"]).decode()
    for word in ["Müller & Söhne GmbH","A-TEST-1","Testweg","31.12.2029","Unterschrift","Béla Nagy","Datenschutz","1.380,40"]:
        assert word in text,word
    assert "A-TEST-2" not in text and "ENTWURF" not in text
    btn("Abschluss erfassen");a.check('dialog [name=accepted]');btn("Abschluss bestätigen");sync()
    assert a.evaluate("db.contacts[1].phase==='Gewonnen' && items(db.contacts[1],'contracts').length===1 && !pendingAgreements().length")
    btn('Zur Kundenakte')
    assert a.locator('#offer-0').get_by_text('Vertrag öffnen').count()==1
    btn('Schließen')
    a.reload();sync();nav('Büro')
    assert 'A-TEST-1'==a.evaluate("items(db.contacts[1],'contracts')[0].source")
    assert not errors,errors
    print("Vertrag OK")
