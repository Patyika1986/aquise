"""Run against empty isolated local server, no external email or notifications."""
import os,uuid,subprocess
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
    request=dict(name="Tina Test",company="Muster GmbH",message="Ein Angebot für unsere Website bitte.",email="test@example.org",submissionId=str(uuid.uuid4()),service="Webdesign")
    assert a.request.post(base+"/api/inbox",data=request).status==403
    assert a.request.post(base+"/api/inbox",headers={"Origin":"https://peters-digital-factory.de"},data=request).status==201
    a.goto(base)
    a.wait_for_selector("text=Bitte melde dich erneut an.")
    a.fill("#pass",os.environ["APP_PASSWORD"]);a.click("#enter");sync()
    a.evaluate("go(7)");click("Übernehmen");click("Speichern");sync()
    assert a.evaluate("db.contacts[0].firma")==request["company"]
    assert a.evaluate("api('inbox').then(x=>x.leads.length)")==0
    a.evaluate("go(1);fileView(0)");check()
    click("＋ Aufgabe oder Termin");fill("next","Test");click("Termin speichern")
    a.evaluate("fileView(0)");click("＋ Aufgabe oder Termin");fill("next","Test zwei");fill("time","13:00");click("Termin speichern");sync()
    a.evaluate("go(0)");assert a.locator(".agenda .entry").count()==2
    a.evaluate("go(8)");check()
    if a.evaluate("catalog.length"):
        assert a.locator(".priceitem").count()==25
        click("Interne Kalkulation");check()
        with a.expect_download() as doc:click("Internes PDF ↓")
        assert "Pruefung" in doc.value.suggested_filename
        click("Kundenpreisliste")
        with a.expect_download() as doc:click("Kunden-PDF ↓")
        assert doc.value.suggested_filename=="Preisliste-B2B.pdf"
        a.fill("#priceQuery","Profil Aktiv");click("Angebot erstellen");a.select_option("dialog [name=client]",index=1);click("Zum Angebot")
        a.check("dialog [name=paid]");assert a.input_value("dialog [name=setup]")=="0";click("Abbrechen")
        a.fill("#priceQuery","Onepager");click("Angebot erstellen");a.select_option("dialog [name=client]",index=1);click("Zum Angebot")
        assert a.evaluate("document.querySelector('[name=setup]').value==catalog[0].setup")
        a.select_option("dialog [name=basis]",value="web")
    else:
        a.evaluate("fileView(0)");click("＋ Angebot")
        fill("title","Onepager");fill("setup","299");fill("months","24");fill("monthly","50")
    fill("scope","Paket mit Hosting und Wartung.");check();click("Angebot speichern");sync()
    assert a.evaluate("db.contacts[0].value")=="1499"
    a.evaluate("fileView(0)")
    with a.expect_download() as save:click("PDF ↓")
    pdf=save.value.path()
    assert "1.783,81" in subprocess.check_output(["pdftotext",str(pdf),"-"]).decode()
    a.set_input_files('dialog input[type=file]',{"name":"Angebot.pdf","mimeType":"application/pdf","buffer":pdf.read_bytes()})
    a.wait_for_selector("text=Angebot.pdf");check()
    with a.expect_download() as down:click("Laden")
    assert down.value.path().read_bytes()==pdf.read_bytes()
    click("E-Mail");assert "Tina Test" in a.input_value("dialog [name=body]")
    assert a.is_disabled("#openMail")
    click("Schließen");a.evaluate("go(5)");check()
    a.select_option(".card select",label="Gewonnen")
    click("Ziel ändern");fill("goal","2000");click("Speichern");check()
    a.evaluate("fileView(0)");click("Bestehenden Vertrag manuell erfassen");click("＋ Vertrag");fill("title","Service");fill("fee","50");click("Speichern")
    a.evaluate("go(6)");assert "50,00" in a.inner_text("#app")
    click("Frist prüfen");fill("review",a.evaluate("today()"));click("Speichern")
    assert "1 fällig" in a.inner_text("#app")
    a.evaluate("go(2)");click("Im Kalender planen");click("Speichern");check();assert a.evaluate("db.posts.length")==1
    a.evaluate("go(7)")
    a.set_input_files("#app input[type=file]",{"name":"leads.csv","mimeType":"text/csv","buffer":b"Firma;Telefon\nMuster;123456\nAndere;123457\nAndere;123457"})
    a.wait_for_selector("#preview input");assert a.locator("#preview input:enabled").count()==1
    a.check("#preview input:enabled");click("Auswahl übernehmen");sync()
    assert a.evaluate("db.contacts.length")==2
    token=a.evaluate("api('feed',{enable:true}).then(x=>x.token)")
    feed=base+"/api/calendar?key="+token
    assert a.request.get(feed).text().count("BEGIN:VEVENT")==2
    assert a.evaluate("api('settings').then(x=>x.key.length)")>50
    a.evaluate("go(1);stopContact(0)");click("Jetzt sperren");sync()
    assert "BEGIN:VEVENT" not in a.request.get(feed).text()
    a.evaluate("api('feed',{enable:false})")
    assert a.request.get(feed).status==404
    cid=a.evaluate("db.contacts[0].cid")
    a.evaluate("removeContact(0);recover(0,true)");sync()
    assert not a.evaluate("cid=>api('files',{cid}).then(x=>x.files)",cid)
    assert not errors,errors
    print("Office OK")
