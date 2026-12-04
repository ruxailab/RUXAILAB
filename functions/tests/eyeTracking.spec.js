import { jest } from '@jest/globals';

const mockSet = jest.fn();
const mockGet = jest.fn();
const mockDoc = jest.fn(() => ({
  set: mockSet,
  get: mockGet,
  id: 'mock-calib-id',
}));
const mockCollection = jest.fn(() => ({
  doc: mockDoc,
}));

jest.unstable_mockModule('../src/core/firebase/f.firebase.js', () => ({
  admin: {
    firestore: Object.assign(jest.fn().mockReturnValue({
      collection: mockCollection,
    }), {
      FieldValue: {
        serverTimestamp: jest.fn().mockReturnValue('mock-timestamp')
      }
    })
  },
  functions: {
    onRequest: jest.fn((opts) => opts?.handler || opts),
  },
}));

const { receiveCalibration, getCalibrationConfig } = await import('../src/https/eyeTracking.js');

describe('eyeTracking.js', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGet.mockReset();
    mockSet.mockReset();
  });

  describe('receiveCalibration', () => {
    it('returns 405 if not POST', async () => {
      const req = { method: 'GET' };
      const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
      
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(405);
      expect(res.send).toHaveBeenCalledWith('Method Not Allowed');
    });

    it('returns 400 if session_id is missing', async () => {
      const req = { method: 'POST', body: {} };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      
      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'session_id is required' });
    });

    it('returns 400 if fixed_points is not an array', async () => {
      const req = { method: 'POST', body: { session_id: 'session-123' } };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'fixed_points must be an array' });
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('returns 400 if calib_points is not an array', async () => {
      const req = { method: 'POST', body: { session_id: 'session-123', fixed_points: [] } };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'calib_points must be an array' });
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('saves calibration to calibrations collection and returns 200 with calibrationId', async () => {
      const fixedPoints = [[100, 200]];
      const calibPoints = [[102, 198]];
      const req = {
        method: 'POST',
        body: {
          session_id: 'session-123',
          screen_height: 1080,
          screen_width: 1920,
          k: 5,
          model: 'ridge',
          study_id: 'study-1',
          user_id: 'user-123',
          timestamp: 1700000000,
          fixed_points: fixedPoints,
          calib_points: calibPoints,
        },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await receiveCalibration(req, res);

      expect(mockCollection).toHaveBeenCalledWith('calibrations');
      expect(mockSet).toHaveBeenCalledWith({
        sessionId: 'session-123',
        screenHeight: 1080,
        screenWidth: 1920,
        k: 5,
        model: 'ridge',
        userId: 'user-123',
        studyId: 'study-1',
        timestamp: 1700000000,
        fixedPoints,
        calibPoints,
        createdAt: 'mock-timestamp',
      });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Calibration saved successfully',
        calibrationId: 'mock-calib-id',
      });
    });

    it('handles exceptions correctly', async () => {
      const req = {
        method: 'POST',
        body: {
          session_id: 'session-error',
          fixed_points: [],
          calib_points: [],
        },
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      mockSet.mockRejectedValueOnce(new Error('Calib Error'));

      await receiveCalibration(req, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({ error: 'Calib Error' });
    });
  });

  describe('getCalibrationConfig', () => {
    it('returns 405 if not GET', async () => {
        const req = { method: 'POST' };
        const res = { status: jest.fn().mockReturnThis(), send: jest.fn() };
        
        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(405);
        expect(res.send).toHaveBeenCalledWith('Method Not Allowed');
    });

    it('returns 400 if testId is missing', async () => {
        const req = { method: 'GET', query: {} };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
        
        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ error: 'testId is required' });
    });

    it('returns 404 if test not found', async () => {
        const req = { method: 'GET', query: { testId: 'not-exist' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: false });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ error: 'Test not found' });
    });

    it('returns 404 if config is missing', async () => {
        const req = { method: 'GET', query: { testId: 'no-config' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: true, data: () => ({ calibrationConfig: null }) });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ error: 'Calibration config not found in test' });
    });

    it('returns config data correctly', async () => {
        const req = { method: 'GET', query: { testId: 'has-config' } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

        mockGet.mockResolvedValueOnce({ exists: true, data: () => ({ calibrationConfig: { color: 'blue' } }) });

        await getCalibrationConfig(req, res);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({ testId: 'has-config', calibrationConfig: { color: 'blue' } });
    });
  });
});
