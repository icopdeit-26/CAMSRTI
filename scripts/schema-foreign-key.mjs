// Match semantic FK identity independently of generated vs historical constraint names.
const actions={a:'no action',r:'restrict',c:'cascade',n:'set null',d:'set default'};
const action=value=>String(actions[value]??value??'no action').toLowerCase().replaceAll('_',' ');
export function declaredFkSignature(table,fk){
 return JSON.stringify([table,fk.columnsFrom,fk.tableTo,fk.columnsTo,action(fk.onUpdate),action(fk.onDelete)]);
}
export function physicalFkSignature(fk){
 return JSON.stringify([fk.table_name,fk.columns_from,fk.table_to,fk.columns_to,action(fk.update_action),action(fk.delete_action)]);
}
