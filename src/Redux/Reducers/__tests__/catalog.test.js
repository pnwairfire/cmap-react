import catalogReducer from '../catalog';
import states from '../../../enums/asyncRequestStates';
import { DATASET_VISUALIZABLE_VARS_STORE } from '../../actionTypes/catalog';

describe('catalog reducer', () => {
  const baseState = {
    datasetDetailsPage: {
      selectedDatasetShortname: 'tblHMS_Smoke_Plumes',
      visualizableVariables: null,
      visualizableVariablesLoadingState: states.inProgress,
      visualizationSelection: null,
      visualizableDataByName: null,
    },
  };

  it('handles DATASET_VISUALIZABLE_VARS_STORE with empty variables (Visualize = 0 datasets)', () => {
    const payload = { variables: [], stats: { lat: { count: 11598 } } };
    const next = catalogReducer(baseState, {
      type: DATASET_VISUALIZABLE_VARS_STORE,
      payload,
    });

    expect(next.datasetDetailsPage.visualizableVariablesLoadingState).toBe(
      states.succeeded,
    );
    expect(next.datasetDetailsPage.visualizableVariables).toEqual(payload);
    expect(next.datasetDetailsPage.visualizationSelection).toBeNull();
    expect(next.datasetDetailsPage.visualizableDataByName).toEqual({});
  });

  it('selects the first visualizable variable when variables are present', () => {
    const payload = {
      variables: [{ Short_Name: 'pm25' }, { Short_Name: 'temp' }],
    };
    const next = catalogReducer(baseState, {
      type: DATASET_VISUALIZABLE_VARS_STORE,
      payload,
    });

    expect(next.datasetDetailsPage.visualizationSelection).toBe('pm25');
    expect(next.datasetDetailsPage.visualizableDataByName).toEqual({
      pm25: { data: null, loadingState: states.notTried },
      temp: { data: null, loadingState: states.notTried },
    });
  });
});
