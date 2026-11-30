import json
import sys
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing

def main():
    with open(sys.argv[1], encoding="utf-8") as source:
        record = json.load(source)
    pdfmetrics.registerFont(TTFont("DejaVu", "/usr/share/fonts/ttf-dejavu/DejaVuSans.ttf"))
    styles = getSampleStyleSheet()
    for style in styles.byName.values():
        style.fontName = "DejaVu"
    def para(value, style="BodyText"):
        return Paragraph(escape(str(value if value is not None else "")), styles[style])
    snapshot = record["snapshot"]
    story = [para("RTI CyberAcademy", "Title"), para("Issued Academic Transcript", "Heading2"),
             para("Number: " + record["id"]), para("Issued: " + record["issuedAt"]), Spacer(1, 12)]
    fields = [("Student number","studentNumber"),("Name","name"),("Program","program"),("Cohort","cohort"),
              ("Curriculum version","curriculumVersion"),("Final score","finalScore"),("Attendance","attendance")]
    table = Table([[para(label),para(snapshot.get(key))] for label,key in fields], colWidths=[145,350])
    table.setStyle(TableStyle([("VALIGN",(0,0),(-1,-1),"TOP"),("LINEBELOW",(0,0),(-1,-1),0.3,colors.lightgrey)]))
    story.append(table)
    for key,label in [("grades","Assessment results"),("lmsGrades","LMS results"),("competencies","Verified competencies")]:
        story.append(para(label,"Heading2"))
        for row in snapshot.get(key, []):
            story.append(para(" | ".join(str(v) for v in row.values())))
    story.append(para("Verification","Heading2"))
    qr = QrCodeWidget(record["verificationUrl"])
    x1,y1,x2,y2 = qr.getBounds()
    scale = 100 / max(x2-x1,y2-y1)
    drawing = Drawing(100,100,transform=[scale,0,0,scale,-x1*scale,-y1*scale])
    drawing.add(qr)
    story.extend([drawing,para("Verification code: "+record["verificationCode"]),para("SHA-256: "+record["digest"])])
    SimpleDocTemplate(sys.argv[2],pagesize=A4,title="RTI Academic Transcript").build(story)

if __name__ == "__main__":
    main()
