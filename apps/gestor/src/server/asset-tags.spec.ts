import { nextAssetTags } from './asset-tags';

describe('nextAssetTags', () => {
  it('numera a partir de 01 com o código interno do modelo', () => {
    expect(nextAssetTags('5.001', [], 3)).toEqual(['5.001-01', '5.001-02', '5.001-03']);
  });

  it('pula patrimônios já usados, sem diferenciar maiúsculas', () => {
    expect(nextAssetTags('eq7', ['EQ7-01', ' eq7-03 '], 2)).toEqual(['eq7-02', 'eq7-04']);
  });
});
