import { BadRequestException } from '@nestjs/common';
import { assertOperationalText } from './patient-data-policy';

describe('assertOperationalText', () => {
  it('rejects Vietnamese patient identifiers with or without diacritics', () => {
    expect(() => assertOperationalText('Mã bệnh án: 123')).toThrow(
      BadRequestException,
    );
    expect(() => assertOperationalText('Ten benh nhan')).toThrow(
      BadRequestException,
    );
  });

  it('allows ordinary operational descriptions', () => {
    expect(() =>
      assertOperationalText('Kiểm tra nguồn điện và tình trạng thiết bị'),
    ).not.toThrow();
  });
});
