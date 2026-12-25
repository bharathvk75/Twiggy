import ts from 'typescript-eslint'
export default [
  ...ts.configs.recommended,
  {rules:{'@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}],
    'no-unreachable':'error','no-dupe-keys':'error','no-constant-condition':'error',
    'no-eval':'error','no-debugger':'error','eqeqeq':['error','always',{null:'ignore'}]}}
]
