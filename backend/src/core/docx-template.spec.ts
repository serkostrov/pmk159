import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { describe, expect, it } from 'vitest';
import { convertMergeFields, docxText } from './docx-template.js';

const complexField = (first: string, second: string) => `
<w:p>
  <w:r><w:rPr><w:b/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>
  <w:r><w:instrText xml:space="preserve">${first}</w:instrText></w:r>
  <w:r><w:instrText xml:space="preserve">${second}</w:instrText></w:r>
  <w:r><w:fldChar w:fldCharType="separate"/></w:r>
  <w:r><w:t>Старое значение</w:t></w:r>
  <w:r><w:fldChar w:fldCharType="end"/></w:r>
</w:p>`;

const simpleField = (name: string) => `
<w:p><w:fldSimple w:instr="MERGEFIELD &quot;${name}&quot;"><w:r><w:rPr><w:b/></w:rPr><w:t>Старое</w:t></w:r></w:fldSimple></w:p>`;

function fictionalDocx(documentXml: string): Buffer {
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${documentXml}<w:sectPr/></w:body>
</w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' }) as Buffer;
}

describe('Конвертер MERGEFIELD → теги', () => {
  it('находит поле, разбитое Word на несколько run’ов', () => {
    const xml = complexField(' MERGE', 'FIELD "Наименование_работ_" ');
    const result = convertMergeFields(xml);
    expect(result.xml).toContain('{works}');
    expect(result.xml).not.toContain('MERGEFIELD');
    expect(result.fields).toEqual([{ name: 'Наименование_работ_', tag: 'works' }]);
  });

  it('заменяет простое поле fldSimple и сохраняет жирный run', () => {
    const result = convertMergeFields(simpleField('СНиП'));
    expect(result.xml).toContain(
      '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">{standards}</w:t></w:r>',
    );
    expect(result.unknown).toEqual([]);
  });

  it('возвращает незнакомые поля для ручной привязки', () => {
    const result = convertMergeFields(complexField(' MERGEFIELD ', '"Поле_Заказчика"'));
    expect(result.unknown).toEqual(['Поле_Заказчика']);
    expect(result.xml).not.toContain('Поле_Заказчика');
  });

  it('рендерит вымышленный docx после конвертации', () => {
    const xml = [
      complexField(' MERGE', 'FIELD "Наименование_работ_" '),
      simpleField('Номер_акта'),
      simpleField('Исполнитель'),
    ].join('');
    const converted = convertMergeFields(xml);
    const zip = new PizZip(fictionalDocx(converted.xml));
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '',
    });
    doc.render({
      works: 'Устройство стяжки',
      actNumber: '12',
      contractorOrganization: 'ООО «Пример»',
    });
    const output = doc.getZip().generate({ type: 'nodebuffer' }) as Buffer;
    const text = docxText(new PizZip(output).file('word/document.xml')?.asText() ?? '');
    expect(text).toContain('Устройство стяжки');
    expect(text).toContain('12');
    expect(text).toContain('ООО «Пример»');
    expect(text).not.toContain('Старое значение');
  });
});
