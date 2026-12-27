import {test} from 'node:test';
import assert from 'node:assert/strict';
import {declaredFkSignature,physicalFkSignature} from './schema-foreign-key.mjs';
test('equivalent generated and historical FK names match; cascade and columns matter',()=>{
 const declared={name:'generated',columnsFrom:['tenant_id'],tableTo:'tenants',columnsTo:['id'],onDelete:'cascade',onUpdate:'no action'};
 const actual={name:'historical',table_name:'invoices',columns_from:['tenant_id'],table_to:'tenants',columns_to:['id'],update_action:'a',delete_action:'c'};
 assert.equal(declaredFkSignature('invoices',declared),physicalFkSignature(actual));
 assert.notEqual(declaredFkSignature('invoices',declared),physicalFkSignature({...actual,delete_action:'a'}));
 assert.notEqual(declaredFkSignature('invoices',declared),physicalFkSignature({...actual,columns_to:['other']}));
});
