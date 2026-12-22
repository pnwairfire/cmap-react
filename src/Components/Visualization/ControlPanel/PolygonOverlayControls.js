// Control Panel section for Fire Perimeters & NOAA HMS Smoke Plumes overlays
import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  Checkbox,
  FormControlLabel,
  Grid,
  Typography,
  withStyles,
} from '@material-ui/core';
import {
  setOverlayFirePerimetersVisible,
  setOverlayHmsSmokeVisible,
  setOverlaySmokeDensities,
} from '../../../Redux/actions/visualization';
import { SMOKE_DENSITIES_ORDERED } from '../helpers/polygonOverlayHelpers';
import colors from '../../../enums/colors';

const styles = () => ({
  sectionRoot: {
    width: '100%',
    padding: '6px 7px 4px 7px',
    marginTop: '6px',
    borderTop: '1px solid rgba(255, 255, 255, 0.16)',
    textAlign: 'left',
  },
  heading: {
    fontSize: '12px',
    fontWeight: 600,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    color: colors.primary,
    marginBottom: '2px',
  },
  rowLabel: {
    marginLeft: '-6px',
    marginRight: 0,
    width: '100%',
    '& .MuiFormControlLabel-label': {
      fontSize: '13px',
      color: '#eee',
    },
  },
  densityRow: {
    paddingLeft: '18px',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '4px',
  },
  densityLabel: {
    marginRight: '6px',
    '& .MuiFormControlLabel-label': {
      fontSize: '12px',
      color: '#ccc',
    },
  },
  checkbox: {
    padding: '3px 6px',
  },
  metaNote: {
    fontSize: '11px',
    color: '#ffd54f',
    paddingLeft: '4px',
    marginTop: '2px',
  },
  statusBadge: {
    fontSize: '11px',
    color: '#aaa',
    marginLeft: '4px',
  },
});

const PolygonOverlayControls = ({ classes }) => {
  const dispatch = useDispatch();
  const overlayPolygons = useSelector((state) => state.overlayPolygons || {});

  const {
    showFirePerimeters = false,
    showHmsSmoke = false,
    smokeDensities = SMOKE_DENSITIES_ORDERED,
    firePerimeters = {},
    hmsSmoke = {},
  } = overlayPolygons;

  const fireCount =
    firePerimeters.data && Array.isArray(firePerimeters.data.features)
      ? firePerimeters.data.features.length
      : null;
  const smokeCount =
    hmsSmoke.data && Array.isArray(hmsSmoke.data.features)
      ? hmsSmoke.data.features.length
      : null;

  const fireTruncated = Boolean(
    firePerimeters.data &&
      firePerimeters.data.meta &&
      firePerimeters.data.meta.truncated,
  );
  const smokeTruncated = Boolean(
    hmsSmoke.data && hmsSmoke.data.meta && hmsSmoke.data.meta.truncated,
  );

  const handleToggleSmokeDensity = (tier) => {
    const current = new Set(smokeDensities || []);
    if (current.has(tier)) {
      current.delete(tier);
    } else {
      current.add(tier);
    }
    const ordered = SMOKE_DENSITIES_ORDERED.filter((d) => current.has(d));
    dispatch(setOverlaySmokeDensities(ordered));
  };

  return (
    <Grid item xs={12} className={classes.sectionRoot}>
      <Typography className={classes.heading}>
        Fire &amp; Smoke Overlays
      </Typography>

      <FormControlLabel
        className={classes.rowLabel}
        control={
          <Checkbox
            color="primary"
            size="small"
            className={classes.checkbox}
            checked={Boolean(showFirePerimeters)}
            onChange={(e) =>
              dispatch(setOverlayFirePerimetersVisible(e.target.checked))
            }
          />
        }
        label={
          <span>
            Fire Perimeters (NIFC)
            {showFirePerimeters && (
              <span className={classes.statusBadge}>
                {firePerimeters.loading
                  ? '(loading...)'
                  : fireCount !== null
                  ? `(${fireCount})`
                  : ''}
              </span>
            )}
          </span>
        }
      />

      <FormControlLabel
        className={classes.rowLabel}
        control={
          <Checkbox
            color="primary"
            size="small"
            className={classes.checkbox}
            checked={Boolean(showHmsSmoke)}
            onChange={(e) =>
              dispatch(setOverlayHmsSmokeVisible(e.target.checked))
            }
          />
        }
        label={
          <span>
            HMS Smoke Plumes (NOAA)
            {showHmsSmoke && (
              <span className={classes.statusBadge}>
                {hmsSmoke.loading
                  ? '(loading...)'
                  : smokeCount !== null
                  ? `(${smokeCount})`
                  : ''}
              </span>
            )}
          </span>
        }
      />

      {showHmsSmoke && (
        <div className={classes.densityRow}>
          {SMOKE_DENSITIES_ORDERED.map((tier) => (
            <FormControlLabel
              key={tier}
              className={classes.densityLabel}
              control={
                <Checkbox
                  color="primary"
                  size="small"
                  className={classes.checkbox}
                  checked={(smokeDensities || []).includes(tier)}
                  onChange={() => handleToggleSmokeDensity(tier)}
                />
              }
              label={tier}
            />
          ))}
        </div>
      )}

      {(fireTruncated || smokeTruncated) && (
        <Typography className={classes.metaNote}>
          Showing top 2,000 polygons — narrow region or dates for full detail.
        </Typography>
      )}
    </Grid>
  );
};

export default withStyles(styles)(PolygonOverlayControls);
